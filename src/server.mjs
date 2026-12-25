import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, extname, resolve, sep } from 'node:path';
import { randomBytes, createHash, scryptSync, timingSafeEqual } from 'node:crypto';
import { networkInterfaces } from 'node:os';
import { fileURLToPath } from 'node:url';
import QRCode from 'qrcode';
import Busboy from 'busboy';
import sharp from 'sharp';
import { dataRoot, db, makeCustomerAccessCode, restaurantBySlug, safeRestaurantState, staffPermissionCatalog, uploadRoot } from './db.mjs';

const root = resolve(fileURLToPath(new URL('../public/', import.meta.url)));
const port = Number(process.env.PORT ?? 4173);
const host = process.env.HOST ?? '0.0.0.0';
const mime = {'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.svg':'image/svg+xml','.jpg':'image/jpeg','.webp':'image/webp'};
const hash = value => createHash('sha256').update(value).digest('hex');
function requestBaseUrl(req){
  const configured=process.env.PUBLIC_BASE_URL?.trim();if(configured)return configured.replace(/\/$/,'');
  const protocol=String(req.headers['x-forwarded-proto']||(req.socket.encrypted?'https':'http')).split(',')[0].trim(),rawHost=String(req.headers.host||`127.0.0.1:${port}`);
  try{const url=new URL(`${protocol}://${rawHost}`),hostname=url.hostname.toLowerCase(),loopback=hostname==='localhost'||hostname==='::1'||/^127(?:\.\d{1,3}){3}$/.test(hostname);if(loopback){const localAddress=Object.values(networkInterfaces()).flat().find(item=>item&&!item.internal&&(item.family==='IPv4'||item.family===4))?.address;if(localAddress)url.hostname=localAddress;}return url.origin;}catch{return `${protocol}://${rawHost}`;}
}
const send = (res,status,data) => { res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store'});res.end(JSON.stringify(data)); };
const fail = (res,status,message) => send(res,status,{error:message});
function effectivePermissions(user){
  const permissions=Object.fromEntries(Object.keys(staffPermissionCatalog).map(key=>[key,false]));
  if(user.role==='manager')return Object.fromEntries(Object.keys(permissions).map(key=>[key,true]));
  if(user.role_id)for(const row of db.prepare('SELECT permission_key FROM staff_role_permissions WHERE role_id=?').all(user.role_id))if(row.permission_key in permissions)permissions[row.permission_key]=true;
  let stored=[];try{stored=JSON.parse(user.additional_permissions_json||'[]');}catch{}
  if(Array.isArray(stored))for(const key of stored)if(key in permissions)permissions[key]=true;
  return permissions;
}
const can=(user,key)=>user.role==='manager'||effectivePermissions(user)[key]===true;
const auditStaff=(restaurantId,actorId,action,subjectUserId=null,details={})=>db.prepare('INSERT INTO staff_audit_events(restaurant_id,actor_id,subject_user_id,action,details_json) VALUES (?,?,?,?,?)').run(restaurantId,actorId,subjectUserId,action,JSON.stringify(details));
const hasAdminAccess=user=>user.role==='manager'||['manageSettings','manageProducts','managePromotions','manageTables','manageTeam'].some(key=>effectivePermissions(user)[key]);
async function body(req) {
  let raw=''; for await(const chunk of req) { raw += chunk; if(raw.length>128_000) throw Object.assign(new Error('Corpo muito grande'),{status:413}); }
  try { return raw ? JSON.parse(raw) : {}; } catch { throw Object.assign(new Error('JSON inválido'),{status:400}); }
}
async function uploadedProductImage(req) {
  return new Promise((resolveImage, reject) => {
    let parser;
    try { parser = Busboy({ headers: req.headers, limits: { files: 1, fileSize: 8 * 1024 * 1024, fields: 0 } }); }
    catch { reject(Object.assign(new Error('Envie uma imagem JPEG, PNG ou WebP'), {status:400})); return; }
    let chunks = [], found = false, tooLarge = false;
    parser.on('file', (name, stream, info) => {
      if (name !== 'image' || found) { stream.resume(); return; }
      found = true;
      stream.on('limit', () => { tooLarge = true; });
      stream.on('data', chunk => chunks.push(chunk));
    });
    parser.on('error', () => reject(Object.assign(new Error('Upload inválido'), {status:400})));
    parser.on('close', async () => {
      if (tooLarge) return reject(Object.assign(new Error('A imagem deve ter no máximo 8 MB'), {status:413}));
      if (!found || !chunks.length) return reject(Object.assign(new Error('Selecione uma imagem'), {status:400}));
      try {
        const input = Buffer.concat(chunks);
        const metadata = await sharp(input, { limitInputPixels: 20_000_000 }).metadata();
        if (!['jpeg','png','webp'].includes(metadata.format)) throw new Error('Formato');
        const output = await sharp(input, { limitInputPixels: 20_000_000 }).rotate().resize(1200, 900, {fit:'cover',position:'attention'}).webp({quality:84,effort:4}).toBuffer();
        resolveImage(output);
      } catch { reject(Object.assign(new Error('Imagem inválida. Use JPEG, PNG ou WebP'), {status:400})); }
    });
    req.pipe(parser);
  });
}
function cookie(req,name) { return (req.headers.cookie??'').split(';').map(v=>v.trim()).find(v=>v.startsWith(name+'='))?.slice(name.length+1); }
function auth(req,restaurantId,roles=[]) {
  const token=cookie(req,'mesaflow_session'); if(!token) return null;
  const session=db.prepare(`SELECT u.id,u.restaurant_id,u.username,u.display_name,u.role,u.role_id,u.active,u.permissions_json,u.additional_permissions_json,s.device_id,s.expires_at FROM sessions s
    JOIN users u ON u.id=s.user_id WHERE s.token_hash=?`).get(hash(decodeURIComponent(token)));
  if(!session||session.expires_at<Date.now()||session.restaurant_id!==restaurantId||!session.active) return null;
  if(session.device_id&&!db.prepare('SELECT 1 FROM staff_devices WHERE id=? AND user_id=? AND restaurant_id=? AND active=1').get(session.device_id,session.id,restaurantId))return null;
  if(roles.length&&!roles.includes(session.role)) return null;
  return session;
}
const activePromotions = (rid,now=new Date()) => {
  const day=now.getDay(),clock=now.toTimeString().slice(0,5),date=now.toISOString().slice(0,10);
  return db.prepare(`SELECT p.*,GROUP_CONCAT(pp.product_id) AS product_ids FROM promotions p
    LEFT JOIN promotion_products pp ON pp.promotion_id=p.id WHERE p.restaurant_id=? AND p.active=1
    AND p.starts_on<=? AND (p.ends_on IS NULL OR p.ends_on>=?)
    AND p.start_time<=? AND p.end_time>=? GROUP BY p.id ORDER BY CASE p.kind WHEN 'festival_benefit' THEN 0 ELSE 1 END,p.id`).all(rid,date,date,clock,clock)
    .map(p=>({...p,days:JSON.parse(p.days_json),productIds:p.product_ids?p.product_ids.split(',').map(Number):[],
      prices:Object.fromEntries(db.prepare('SELECT product_id,discount_price_cents FROM promotion_products WHERE promotion_id=?').all(p.id).map(row=>[row.product_id,row.discount_price_cents]))}))
    .filter(p=>!p.days.length||p.days.includes(day));
};
const validDate=value=>{
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
  const date=new Date(`${value}T00:00:00.000Z`);return !Number.isNaN(date.valueOf())&&date.toISOString().slice(0,10)===value;
};
function promotionDateError(input) {
  const start=String(input.startsOn??''),end=String(input.endsOn??'');
  if(!validDate(start))return 'Informe uma data de início válida';
  if(end&&(!validDate(end)||end<start))return 'A data final deve ser válida e igual ou posterior ao início';
  return null;
}
function promotionProductPrice(input,kind,productId,product) {
  const raw=kind==='festival_benefit'?(input.festivalDiscountPrices??{})[productId]:input.discountPriceCents;
  if(raw==null||raw==='')return null;
  const price=Number(raw);
  if(!Number.isInteger(price)||price<0||price>=Number(product.price_cents))throw Object.assign(new Error(`Preço promocional inválido para ${product.name}`),{status:400});
  return price;
}
function applyActivePromotionsToOpenTabs(restaurantId,actorId=null,forcePromotionId=null) {
  const promotions=activePromotions(restaurantId);if(!promotions.length)return 0;
  const tabs=db.prepare("SELECT id,festival_guests FROM tabs WHERE restaurant_id=? AND status='open'").all(restaurantId);
  const changedByOrder=new Map();let changedCount=0;
  for(const promo of promotions) {
    const productIds=promo.productIds;if(!productIds.length)continue;
    const marks=productIds.map(()=>'?').join(',');
    for(const tab of tabs) {
      let remaining=promo.kind==='festival_benefit'?Number(tab.festival_guests)*Number(promo.benefit_per_guest):Infinity;
      if(promo.kind==='festival_benefit'&&remaining<=0)continue;
      const items=db.prepare(`SELECT i.*,o.id AS parent_order_id,o.created_at FROM order_items i JOIN orders o ON o.id=i.order_id
        WHERE i.restaurant_id=? AND o.tab_id=? AND o.status!='cancelled' AND i.product_id IN (${marks}) ORDER BY o.created_at,o.id,i.id`).all(restaurantId,tab.id,...productIds);
      for(const item of items) {
        if(item.promotion_id&&item.promotion_id!==promo.id)continue;
        if(item.promotion_id===promo.id&&forcePromotionId!==promo.id&&
          (promo.kind==='discount'||Number(item.promo_free_quantity)+Number(item.promo_discount_quantity||0)>0)) {
          if(promo.kind==='festival_benefit')remaining=Math.max(0,remaining-Number(item.promo_free_quantity)-Number(item.promo_discount_quantity||0));
          continue;
        }
        let unitPrice=Number(item.unit_price_cents),freeQuantity=Number(item.promo_free_quantity),discountQuantity=0,discountPrice=null;
        if(promo.kind==='festival_benefit') {const entitlement=Math.min(Number(item.quantity),remaining);remaining-=entitlement;if(promo.prices[item.product_id]!=null){discountQuantity=entitlement;discountPrice=Number(promo.prices[item.product_id]);}else freeQuantity=entitlement;if(!entitlement&&item.promotion_id!==promo.id)continue;}
        else if(promo.prices[item.product_id]!=null)unitPrice=Number(promo.prices[item.product_id]);
        else continue;
        if(item.promotion_id===promo.id&&unitPrice===Number(item.unit_price_cents)&&freeQuantity===Number(item.promo_free_quantity)&&discountQuantity===Number(item.promo_discount_quantity||0)&&discountPrice===item.promo_discount_price_cents&&item.promotion_name===promo.name)continue;
        db.prepare('UPDATE order_items SET unit_price_cents=?,promo_free_quantity=?,promo_discount_quantity=?,promo_discount_price_cents=?,promotion_id=?,promotion_name=? WHERE id=?')
          .run(unitPrice,freeQuantity,discountQuantity,discountPrice,promo.id,promo.name,item.id);
        changedCount++;const entries=changedByOrder.get(item.parent_order_id)??[];
        entries.push({itemId:item.id,product:item.product_name,freeQuantity,discountQuantity,discountPriceCents:discountPrice,unitPriceCents:unitPrice,promotionId:promo.id,promotionName:promo.name});changedByOrder.set(item.parent_order_id,entries);
      }
    }
  }
  if(changedCount) {
    const history=db.prepare('INSERT INTO order_history(restaurant_id,order_id,actor_id,action,details_json) VALUES (?,?,?,?,?)');
    for(const [orderId,items] of changedByOrder)history.run(restaurantId,orderId,actorId,'promotion_applied',JSON.stringify({items}));
  }
  return changedCount;
}
function customerView(restaurant,tab) {
  const defaults=db.prepare('SELECT * FROM restaurant_qr_settings WHERE restaurant_id=?').get(restaurant.id)||{show_menu:1,show_prices:1,show_items:1,show_total:1,allow_orders:1,allow_calls:1};
  const override=db.prepare('SELECT * FROM table_qr_overrides WHERE table_id=?').get(tab.table_id);
  const qr={...defaults,...override};
  const categories=db.prepare('SELECT * FROM categories WHERE restaurant_id=? ORDER BY sort_order,id').all(restaurant.id);
  const products=db.prepare('SELECT * FROM products WHERE restaurant_id=? AND available=1 ORDER BY category_id,id').all(restaurant.id).map(p=>({...p,options:JSON.parse(p.options_json),imageUrl:p.image_path.startsWith('uploads/')?`/api/public/${restaurant.slug}/products/${p.id}/image`:p.image_path}));
  const orders=db.prepare(`SELECT o.*,json_group_array(json_object('id',i.id,'productId',i.product_id,'name',i.product_name,'quantity',i.quantity,
    'options',json(i.options_json),'note',i.note,'unitPriceCents',i.unit_price_cents,'promoFreeQuantity',i.promo_free_quantity,'promoDiscountQuantity',i.promo_discount_quantity,'promoDiscountPriceCents',i.promo_discount_price_cents,'promotionName',i.promotion_name)) AS items
    FROM orders o LEFT JOIN order_items i ON i.order_id=o.id WHERE o.tab_id=? AND o.status!='cancelled' GROUP BY o.id ORDER BY o.created_at`).all(tab.id)
    .map(o=>({...o,items:JSON.parse(o.items)}));
  const promo=activePromotions(restaurant.id);
  const call=db.prepare("SELECT id,status FROM service_calls WHERE tab_id=? AND status!='done' ORDER BY created_at DESC,id DESC LIMIT 1").get(tab.id)??null;
  return {call,qr,restaurant:{slug:restaurant.slug,name:restaurant.name,logoUrl:restaurant.logo_url,primaryColor:restaurant.primary_color,accentColor:restaurant.accent_color},
    tab:{id:tab.id,code:tab.code,label:tab.label,status:tab.status,tableNumber:tab.table_number,area:tab.area,festivalGuests:tab.festival_guests},
    categories:qr.show_menu?categories:[],products:qr.show_menu?products.map(p=>({...p,showPrice:Boolean(qr.show_prices)})):[],promotions:qr.show_menu?promo:[],orders:qr.show_items?orders:[],totalCents:qr.show_total?orders.reduce((sum,o)=>sum+o.items.reduce((s,i)=>Math.max(0,i.quantity-i.promo_free_quantity-(i.promo_discount_quantity||0))*i.unit_price_cents+(i.promo_discount_quantity||0)*(i.promo_discount_price_cents??i.unit_price_cents),0),0):null};
}
function lookupTab(slug,token) {
  const restaurant=restaurantBySlug(slug); if(!restaurant) return null;
  const tab=db.prepare(`SELECT t.*,d.number AS table_number,d.area FROM tabs t JOIN dining_tables d ON d.id=t.table_id WHERE t.restaurant_id=? AND t.customer_token=?`).get(restaurant.id,token);
  return tab?{restaurant,tab}:null;
}
function prepareOrder({restaurantId,tabId,items}) {
  if(!Array.isArray(items)||!items.length||items.length>40) throw Object.assign(new Error('Inclua entre 1 e 40 itens'),{status:400});
  const tab=db.prepare('SELECT * FROM tabs WHERE id=? AND restaurant_id=? AND status=\'open\'').get(tabId,restaurantId);
  if(!tab) throw Object.assign(new Error('Comanda fechada ou inválida'),{status:409});
  const products=db.prepare('SELECT * FROM products WHERE restaurant_id=? AND available=1').all(restaurantId);
  const byId=new Map(products.map(p=>[p.id,p]));
  const promos=activePromotions(restaurantId);
  const incomingFestivalGuests=items.reduce((count,item)=>count+(byId.get(Number(item.productId))?.kind==='festival'?Number(item.quantity)||0:0),0);
  const eligibleGuests=tab.festival_guests+incomingFestivalGuests;
  const entitlements=promos.filter(p=>p.kind==='festival_benefit'&&eligibleGuests>0);
  const priorByPromotion=new Map(db.prepare(`SELECT i.promotion_id,SUM(i.promo_free_quantity+i.promo_discount_quantity) AS n FROM order_items i JOIN orders o ON o.id=i.order_id
    WHERE i.restaurant_id=? AND o.tab_id=? AND o.status!='cancelled' GROUP BY i.promotion_id`).all(restaurantId,tabId).map(row=>[row.promotion_id,Number(row.n)]));
  const usedByPromotion=new Map(entitlements.map(p=>[p.id,priorByPromotion.get(p.id)||0]));
  let festivalCount=0;
  const prepared=items.map(raw=>{
    const p=byId.get(Number(raw.productId)); if(!p) throw Object.assign(new Error('Produto indisponível'),{status:400});
    const quantity=Number(raw.quantity); if(!Number.isInteger(quantity)||quantity<1||quantity>30) throw Object.assign(new Error('Quantidade inválida'),{status:400});
    const choices=JSON.parse(p.options_json),selected=Array.isArray(raw.options)?raw.options:[];
    for(const item of selected) { const group=choices.find(g=>g.name===item.group); if(!group||!group.choices.includes(item.value)) throw Object.assign(new Error('Opção inválida'),{status:400}); }
    const note=String(raw.note??'').trim().slice(0,300);
    let unitPrice=Number(p.price_cents),free=0,discountQuantity=0,festivalDiscountPrice=null;
    if(p.kind==='festival') festivalCount+=quantity;
    const benefit=entitlements.find(x=>x.product_ids?.split(',').map(Number).includes(p.id));
    if(benefit) {
      const limit=eligibleGuests*Number(benefit.benefit_per_guest);
      const used=usedByPromotion.get(benefit.id)||0;
      const entitlement=Math.max(0,Math.min(quantity,limit-used));usedByPromotion.set(benefit.id,used+entitlement);
      if(benefit.prices[p.id]!=null){discountQuantity=entitlement;festivalDiscountPrice=Number(benefit.prices[p.id]);}else free=entitlement;
      if(entitlement<quantity&&!p.sells_extra) throw Object.assign(new Error(`${p.name}: benefício esgotado e a casa não vende unidades extras`),{status:400});
    }
    const discount=promos.find(x=>x.kind==='discount'&&x.product_ids?.split(',').map(Number).includes(p.id));let appliedDiscount=null;
    if(discount) { const row=db.prepare('SELECT discount_price_cents FROM promotion_products WHERE promotion_id=? AND product_id=?').get(discount.id,p.id); if(row?.discount_price_cents!=null){unitPrice=Number(row.discount_price_cents);appliedDiscount=discount;} }
    const promotion=free>0||discountQuantity>0?benefit:appliedDiscount;
    return {product:p,quantity,selected,note,unitPrice,free,discountQuantity,festivalDiscountPrice,promotionId:promotion?.id??null,promotionName:promotion?.name??''};
  });
  const totalCents=prepared.reduce((sum,item)=>sum+(item.quantity-item.free-item.discountQuantity)*item.unitPrice+item.discountQuantity*(item.festivalDiscountPrice??item.unitPrice),0);
  return {tab,prepared,festivalCount,totalCents};
}
function addOrder({restaurantId,tabId,items,source,actorId=null}) {
  const {prepared,festivalCount}=prepareOrder({restaurantId,tabId,items});
  const insertOrder=db.prepare('INSERT INTO orders(restaurant_id,tab_id,source) VALUES (?,?,?)');
  const orderId=Number(insertOrder.run(restaurantId,tabId,source).lastInsertRowid);
  const insertItem=db.prepare(`INSERT INTO order_items(restaurant_id,order_id,product_id,product_name,quantity,options_json,note,unit_price_cents,promo_free_quantity,promotion_id,promotion_name,promo_discount_quantity,promo_discount_price_cents)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  for(const item of prepared) insertItem.run(restaurantId,orderId,item.product.id,item.product.name,item.quantity,JSON.stringify(item.selected),item.note,item.unitPrice,item.free,item.promotionId,item.promotionName,item.discountQuantity,item.festivalDiscountPrice);
  if(festivalCount) db.prepare('UPDATE tabs SET festival_guests=festival_guests+? WHERE id=?').run(festivalCount,tabId);
  db.prepare('INSERT INTO order_history(restaurant_id,order_id,actor_id,action,details_json) VALUES (?,?,?,?,?)')
    .run(restaurantId,orderId,actorId,'created',JSON.stringify({source,items:prepared.map(i=>({name:i.product.name,quantity:i.quantity,free:i.free,discountQuantity:i.discountQuantity,discountPriceCents:i.festivalDiscountPrice,promotionName:i.promotionName}))}));
  return orderId;
}
function requireStaff(req,res,restaurant,roles=[]) {
  const user=auth(req,restaurant.id,roles); if(!user) { fail(res,401,'Sessão necessária'); return null; } return user;
}
const callStreams=new Map(),customerCallStreams=new Map();
function publishCallChange(restaurantId,tabId) {
  for(const stream of callStreams.get(restaurantId)??[]) {
    const user=auth(stream.req,restaurantId);if(!user) { stream.res.end(); continue; }
    if(can(user,'viewCalls'))stream.res.write('event: calls_changed\ndata: {}\n\n');
  }
  for(const stream of customerCallStreams.get(tabId)??[])stream.res.write('event: call_changed\ndata: {}\n\n');
}
function publishOrderChange(restaurantId,tabId) {
  for(const stream of callStreams.get(restaurantId)??[]) {
    const user=auth(stream.req,restaurantId);if(!user||!can(user,'viewOrders')&&!can(user,'kitchenQueue')) { stream.res.end(); continue; }
    stream.res.write('event: orders_changed\ndata: {}\n\n');
  }
  for(const stream of customerCallStreams.get(tabId)??[])stream.res.write('event: orders_changed\ndata: {}\n\n');
}
function publishKitchenGroupingChange(restaurantId) {
  for(const stream of callStreams.get(restaurantId)??[]) {
    const user=auth(stream.req,restaurantId);
    if(!user) { stream.res.end(); continue; }
    if(can(user,'viewOrders')||can(user,'kitchenQueue')||can(user,'manageSettings'))stream.res.write('event: kitchen_grouping_changed\ndata: {}\n\n');
  }
}
function openCustomerCallStream(req,res,tab) {
  res.writeHead(200,{'content-type':'text/event-stream; charset=utf-8','cache-control':'no-cache, no-transform','connection':'keep-alive','x-accel-buffering':'no'});
  res.write('event: ready\ndata: {}\n\n');
  const streams=customerCallStreams.get(tab.id)??new Set(),stream={res};streams.add(stream);customerCallStreams.set(tab.id,streams);
  const heartbeat=setInterval(()=>res.write(': keep-alive\n\n'),25_000);heartbeat.unref();
  res.on('close',()=>{clearInterval(heartbeat);streams.delete(stream);if(!streams.size)customerCallStreams.delete(tab.id);});
  return true;
}
function openCallStream(req,res,restaurant) {
  const user=requireStaff(req,res,restaurant);
  if(!user)return true;
  if(!can(user,'viewCalls')&&!can(user,'viewOrders')&&!can(user,'kitchenQueue')&&!can(user,'manageSettings')){fail(res,403,'Sem permissão para atualizações da equipe');return true;}
  res.writeHead(200,{'content-type':'text/event-stream; charset=utf-8','cache-control':'no-cache, no-transform','connection':'keep-alive','x-accel-buffering':'no'});
  res.write('event: ready\ndata: {}\n\n');
  const stream={req,res},streams=callStreams.get(restaurant.id)??new Set();streams.add(stream);callStreams.set(restaurant.id,streams);
  const heartbeat=setInterval(()=>{
    if(!auth(req,restaurant.id)) { res.end(); return; }
    res.write(': keep-alive\n\n');
  },25_000);heartbeat.unref();
  res.on('close',()=>{clearInterval(heartbeat);streams.delete(stream);if(!streams.size)callStreams.delete(restaurant.id);});
  return true;
}

const server=createServer(async(req,res)=>{
  try {
    const url=new URL(req.url,`http://${req.headers.host??'localhost'}`),path=url.pathname;
    if(req.method==='GET'&&path==='/api/health') return send(res,200,{ok:true,product:'MesaFlow',version:'0.1.0'});
    if(req.method==='GET'&&path==='/'&&url.searchParams.get('restaurant')&&url.searchParams.get('tab')) {
      res.writeHead(302,{location:'/', 'cache-control':'no-store'});return res.end();
    }
    let imageMatch=path.match(/^\/api\/public\/([^/]+)\/products\/(\d+)\/image$/);
    if(imageMatch&&req.method==='GET') {
      const restaurant=restaurantBySlug(imageMatch[1]);
      const product=restaurant&&db.prepare('SELECT image_path FROM products WHERE id=? AND restaurant_id=?').get(Number(imageMatch[2]),restaurant.id);
      if(!product?.image_path.startsWith('uploads/')) return fail(res,404,'Imagem não encontrada');
      const file=resolve(dataRoot,product.image_path);
      if(!file.startsWith(uploadRoot+sep)) return fail(res,404,'Imagem não encontrada');
      try { const data=await readFile(file);res.writeHead(200,{'content-type':'image/webp','cache-control':'public, max-age=3600','x-content-type-options':'nosniff'});return res.end(data); }
      catch { return fail(res,404,'Imagem não encontrada'); }
    }
    if(path.startsWith('/api/')) {
      const demoLinks=path.match(/^\/api\/public\/([^/]+)\/demo-links$/);
      if(req.method==='GET'&&demoLinks) {
        const restaurant=restaurantBySlug(demoLinks[1]);if(!restaurant||restaurant.slug!=='koi-sushi')return fail(res,404,'Demonstração não encontrada');
        const links=db.prepare("SELECT code,customer_token FROM tabs WHERE restaurant_id=? AND (code LIKE 'KOI-D%' OR code='KOI-101')").all(restaurant.id);
        return send(res,200,{tabs:Object.fromEntries(links.map(tab=>[tab.code,tab.customer_token]))});
      }
      const tableEntry=path.match(/^\/api\/public\/([^/]+)\/table\/([^/]+)(?:\/(resolve))?$/);
      if(tableEntry) {
        const restaurant=restaurantBySlug(tableEntry[1]);if(!restaurant)return fail(res,404,'Restaurante não encontrado');
        const table=db.prepare('SELECT id,number,area FROM dining_tables WHERE restaurant_id=? AND table_token=? AND active=1').get(restaurant.id,tableEntry[2]);
        if(db.prepare('SELECT qr_mode FROM restaurant_qr_settings WHERE restaurant_id=?').get(restaurant.id)?.qr_mode==='cards')return fail(res,409,'Este restaurante usa cartões QR');if(!table)return fail(res,404,'QR da mesa não encontrado');
        if(req.method==='GET'&&!tableEntry[3]) {
          db.exec('BEGIN IMMEDIATE');
          try {
            const openTabs=db.prepare("SELECT id,customer_token,code FROM tabs WHERE restaurant_id=? AND table_id=? AND status='open' ORDER BY opened_at DESC,id DESC").all(restaurant.id,table.id);
            if(openTabs.length>1){db.exec('COMMIT');return send(res,200,{state:'choose',tabs:openTabs.map(item=>({id:item.id,shortId:item.code.slice(-4)}))});}
            let activeTab=openTabs[0];
            if(!activeTab) {
              let code;
              do { code=`${restaurant.slug.slice(0,3).toUpperCase()}-${randomBytes(4).toString('hex').toUpperCase()}`; }
              while(db.prepare('SELECT 1 FROM tabs WHERE code=?').get(code));
              const created=db.prepare("INSERT INTO tabs(restaurant_id,table_id,code,customer_token,customer_access_code,label,opened_by) VALUES (?,?,?,?,?,?,NULL)")
                .run(restaurant.id,table.id,code,randomBytes(32).toString('base64url'),makeCustomerAccessCode(),`Mesa ${table.number}`);
              activeTab=db.prepare('SELECT id,customer_token FROM tabs WHERE id=?').get(Number(created.lastInsertRowid));
            }
            const arrival=db.prepare("INSERT OR IGNORE INTO table_arrivals(restaurant_id,tab_id) VALUES (?,?)").run(restaurant.id,activeTab.id);
            db.exec('COMMIT');
            if(arrival.changes)publishCallChange(restaurant.id,activeTab.id);
            return send(res,200,{state:'ready',customerToken:activeTab.customer_token});
          } catch(error) { db.exec('ROLLBACK'); throw error; }
        }
        if(req.method==='POST'&&tableEntry[3]) {const input=await body(req),tab=db.prepare("SELECT customer_token FROM tabs WHERE restaurant_id=? AND table_id=? AND id=? AND status='open'").get(restaurant.id,table.id,Number(input.tabId));if(!tab)return fail(res,404,'Comanda não encontrada');return send(res,200,{state:'ready',customerToken:tab.customer_token});}
        return fail(res,405,'Método não permitido');
      }
      const landing=path.match(/^\/api\/public\/([^/]+)\/landing$/);
      if(landing&&req.method==='GET') {
        const restaurant=restaurantBySlug(landing[1]);if(!restaurant)return fail(res,404,'Restaurante não encontrado');
        const qrMode=db.prepare('SELECT qr_mode FROM restaurant_qr_settings WHERE restaurant_id=?').get(restaurant.id)?.qr_mode||'table';
        const categories=db.prepare('SELECT id,name,sort_order FROM categories WHERE restaurant_id=? ORDER BY sort_order,id').all(restaurant.id);
        const products=db.prepare('SELECT id,category_id,name,description,price_cents,kind,image_path FROM products WHERE restaurant_id=? AND available=1 ORDER BY category_id,id').all(restaurant.id).map(product=>({...product,imageUrl:product.image_path?.startsWith('uploads/')?`/api/public/${restaurant.slug}/products/${product.id}/image`:product.image_path}));
        return send(res,200,{restaurant:{slug:restaurant.slug,name:restaurant.name,logoUrl:restaurant.logo_url,primaryColor:restaurant.primary_color,accentColor:restaurant.accent_color},qrMode,categories,products,promotions:activePromotions(restaurant.id)});
      }
      const cardEntry=path.match(/^\/api\/public\/([^/]+)\/card\/([^/]+)$/);
      if(cardEntry&&req.method==='GET') {
        const restaurant=restaurantBySlug(cardEntry[1]);if(!restaurant)return fail(res,404,'Restaurante nao encontrado');
        const mode=db.prepare('SELECT qr_mode FROM restaurant_qr_settings WHERE restaurant_id=?').get(restaurant.id)?.qr_mode;
        if(mode!=='cards')return fail(res,409,'Este restaurante usa QR fixo por mesa');
        const card=db.prepare(`SELECT c.active,c.archived_at,t.status,t.customer_token FROM physical_cards c LEFT JOIN tabs t ON t.id=c.assigned_tab_id WHERE c.restaurant_id=? AND c.token=?`).get(restaurant.id,cardEntry[2]);
        if(!card||!card.active||card.archived_at)return fail(res,404,'Cartão nao encontrado');
        if(card.status!=='open'||!card.customer_token)return send(res,200,{state:'unassigned'});
        return send(res,200,{state:'ready',customerToken:card.customer_token});
      }
      let publicEvents=path.match(/^\/api\/public\/([^/]+)\/tab\/([^/]+)\/events$/);
    if(req.method==='GET'&&publicEvents) {const found=lookupTab(publicEvents[1],publicEvents[2]);if(!found)return fail(res,404,'QR ou comanda não encontrados');return openCustomerCallStream(req,res,found.tab);}
    let m=path.match(/^\/api\/public\/([^/]+)\/tab\/([^/]+)(?:\/(orders|calls|festival|estimate))?$/);
      if(m) {
        const found=lookupTab(m[1],m[2]); if(!found) return fail(res,404,'QR ou comanda não encontrados');
        const {restaurant,tab}=found;
        const qrDefaults=db.prepare('SELECT * FROM restaurant_qr_settings WHERE restaurant_id=?').get(restaurant.id)||{allow_orders:1,allow_calls:1};
        const qrOverride=db.prepare('SELECT * FROM table_qr_overrides WHERE table_id=?').get(tab.table_id);
        const qr={...qrDefaults,...qrOverride};
        applyActivePromotionsToOpenTabs(restaurant.id);
        if(req.method==='GET'&&!m[3]) return send(res,200,customerView(restaurant,tab));
        if(req.method==='GET'&&m[3]==='calls')return send(res,200,{call:db.prepare("SELECT id,status FROM service_calls WHERE tab_id=? AND status!='done' ORDER BY created_at DESC,id DESC LIMIT 1").get(tab.id)??null});
        if(req.method==='POST'&&m[3]==='estimate') {
          const input=await body(req),preview=prepareOrder({restaurantId:restaurant.id,tabId:tab.id,items:input.items});
          return send(res,200,{totalCents:preview.totalCents,festivalGuests:preview.tab.festival_guests+preview.festivalCount,
            items:preview.prepared.map(item=>({productId:item.product.id,quantity:item.quantity,freeQuantity:item.free,discountQuantity:item.discountQuantity,discountPriceCents:item.festivalDiscountPrice,unitPriceCents:item.unitPrice,promotionName:item.promotionName,lineTotalCents:(item.quantity-item.free-item.discountQuantity)*item.unitPrice+item.discountQuantity*(item.festivalDiscountPrice??item.unitPrice)}))});
        }
        if(req.method==='POST'&&m[3]==='orders') {
          if(!qr.allow_orders)return fail(res,403,'Pedidos por QR estão desativados para esta ocupação');
          const input=await body(req),id=addOrder({restaurantId:restaurant.id,tabId:tab.id,items:input.items,source:'guest'});
          db.prepare("UPDATE table_arrivals SET status='done',close_reason='order_placed',closed_at=CURRENT_TIMESTAMP WHERE tab_id=? AND status='open'").run(tab.id);
          publishOrderChange(restaurant.id,tab.id);const fresh=lookupTab(m[1],m[2]); return send(res,201,{orderId:id,...customerView(restaurant,fresh.tab)});
        }
        if(req.method==='POST'&&m[3]==='calls') {
          if(!qr.allow_calls)return fail(res,403,'Chamados por QR estão desativados para esta ocupação');
          const open=db.prepare("SELECT id FROM service_calls WHERE tab_id=? AND status!='done'").get(tab.id);
          if(open) return send(res,200,{id:open.id,status:db.prepare('SELECT status FROM service_calls WHERE id=?').get(open.id).status,alreadyOpen:true});
          const assigned=db.prepare('SELECT u.id FROM tabs t JOIN users u ON u.id=t.opened_by WHERE t.id=? AND u.role=\'server\'').get(tab.id)?.id??null;
          const result=db.prepare('INSERT INTO service_calls(restaurant_id,tab_id,message,assigned_user_id) VALUES (?,?,?,?)')
            .run(restaurant.id,tab.id,String((await body(req)).message??'Preciso de atendimento').slice(0,180),assigned);
          publishCallChange(restaurant.id,tab.id);return send(res,201,{id:Number(result.lastInsertRowid),status:'open'});
        }
        if(req.method==='POST'&&m[3]==='festival') {
          const input=await body(req),guests=Number(input.guests);
          if(!Number.isInteger(guests)||guests<0||guests>20) return fail(res,400,'Quantidade de participantes inválida');
          const already=db.prepare(`SELECT COALESCE(SUM(i.quantity),0) AS n FROM order_items i JOIN products p ON p.id=i.product_id
            JOIN orders o ON o.id=i.order_id WHERE o.tab_id=? AND o.status!='cancelled' AND p.kind='festival'`).get(tab.id).n;
          if(guests<already) return fail(res,409,'A quantidade não pode ficar abaixo dos festivais já pedidos');
          db.prepare('UPDATE tabs SET festival_guests=? WHERE id=?').run(guests,tab.id);
          return send(res,200,customerView(restaurant,lookupTab(m[1],m[2]).tab));
        }
      }
      m=path.match(/^\/api\/restaurants\/([^/]+)\/(login|logout|invite(?:\/.*)?|staff(?:\/.*)?)$/);
      if(m) {
        const restaurant=restaurantBySlug(m[1]); if(!restaurant) return fail(res,404,'Restaurante não encontrado');
        if(req.method==='GET'&&m[2]==='staff/events') return openCallStream(req,res,restaurant);
                if(m[2]==='login' &&req.method==='POST') {
          const input=await body(req),user=db.prepare('SELECT * FROM users WHERE restaurant_id=? AND username=? AND active=1').get(restaurant.id,String(input.username??''));
          if(!user)return fail(res,401,'Usuário ou senha incorretos');if(user.invite_required&&!user.credential_ready)return fail(res,403,'Ative o convite emitido pela gerência');
          const supplied=String(user.credential_ready?input.password:(input.pin??input.password??''));
          if(user.credential_ready&&supplied.length<10||!user.credential_ready&&!/^\d{4,12}$/.test(supplied))return fail(res,401,'Usuário ou senha incorretos');
          const expected=Buffer.from(user.credential_ready?user.password_hash:user.pin_hash,'hex'),actual=scryptSync(supplied,user.credential_ready?user.password_salt:user.pin_salt,64);
          if(!expected.length||expected.length!==actual.length||!timingSafeEqual(expected,actual))return fail(res,401,'Usuário ou senha incorretos');
          const deviceCookie=cookie(req,'mesaflow_device'),device=db.prepare('SELECT * FROM staff_devices WHERE user_id=? AND restaurant_id=? AND active=1').get(user.id,restaurant.id);
          let deviceId,deviceToken=deviceCookie?decodeURIComponent(deviceCookie):null;
          if(device&&(!deviceToken||hash(deviceToken)!==device.token_hash))return fail(res,403,'Acesso em um novo dispositivo exige convite da gerência');
          if(device)deviceId=device.id;else {deviceToken=randomBytes(32).toString('base64url');deviceId=Number(db.prepare('INSERT INTO staff_devices(restaurant_id,user_id,token_hash,label) VALUES (?,?,?,?)').run(restaurant.id,user.id,hash(deviceToken),String(input.deviceLabel??'Dispositivo').slice(0,80)).lastInsertRowid);}
          const token=randomBytes(32).toString('base64url'),maxAge=30*24*60*60,deviceAge=365*24*60*60,secure=req.socket.encrypted||req.headers['x-forwarded-proto']==='https'?' Secure;':'';
          db.prepare('INSERT INTO sessions(token_hash,user_id,device_id,expires_at) VALUES (?,?,?,?)').run(hash(token),user.id,deviceId,Date.now()+maxAge*1000);
          db.prepare('UPDATE staff_devices SET last_seen_at=CURRENT_TIMESTAMP WHERE id=?').run(deviceId);
          res.writeHead(200,{'content-type':'application/json; charset=utf-8','set-cookie':[`mesaflow_session=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge};${secure}`,`mesaflow_device=${encodeURIComponent(deviceToken)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${deviceAge};${secure}`],'cache-control':'no-store'});
          return res.end(JSON.stringify({user:{id:user.id,name:user.display_name,role:user.role},restaurant:{name:restaurant.name,slug:restaurant.slug}}));
        }
        if(m[2]==='invite/inspect'&&req.method==='GET') {
          const token=new URL(req.url,`http://${req.headers.host||'localhost'}`).searchParams.get('token')||'',invite=db.prepare(`SELECT i.user_id,u.username,u.display_name FROM staff_invites i JOIN users u ON u.id=i.user_id WHERE i.token_hash=? AND i.restaurant_id=? AND i.consumed_at IS NULL AND i.revoked_at IS NULL AND i.expires_at>? AND u.active=1`).get(hash(token),restaurant.id,Date.now());
          return invite?send(res,200,{username:invite.username,name:invite.display_name}):fail(res,410,'Convite inválido, usado ou expirado');
        }
        if(m[2]==='invite/accept'&&req.method==='POST') {
          const input=await body(req),token=String(input.token??''),password=String(input.password??'');if(password.length<10||password.length>200)return fail(res,400,'Crie uma senha com pelo menos 10 caracteres');
          db.exec('BEGIN IMMEDIATE');try {
            const invite=db.prepare(`SELECT i.*,u.username,u.display_name,u.role FROM staff_invites i JOIN users u ON u.id=i.user_id WHERE i.token_hash=? AND i.restaurant_id=? AND i.consumed_at IS NULL AND i.revoked_at IS NULL AND i.expires_at>? AND u.active=1`).get(hash(token),restaurant.id,Date.now());
            if(!invite){db.exec('ROLLBACK');return fail(res,410,'Convite inválido, usado ou expirado');}
            const salt=randomBytes(16).toString('hex'),credential=scryptSync(password,salt,64).toString('hex'),deviceToken=randomBytes(32).toString('base64url'),deviceId=Number(db.prepare('INSERT INTO staff_devices(restaurant_id,user_id,token_hash,label) VALUES (?,?,?,?)').run(restaurant.id,invite.user_id,hash(deviceToken),String(input.deviceLabel??'Dispositivo').slice(0,80)).lastInsertRowid),sessionToken=randomBytes(32).toString('base64url'),maxAge=30*24*60*60,deviceAge=365*24*60*60;
            db.prepare('UPDATE users SET password_salt=?,password_hash=?,credential_ready=1,invite_required=0 WHERE id=?').run(salt,credential,invite.user_id);db.prepare('UPDATE staff_invites SET consumed_at=? WHERE token_hash=?').run(Date.now(),invite.token_hash);db.prepare('UPDATE staff_invites SET revoked_at=? WHERE user_id=? AND token_hash!=? AND consumed_at IS NULL AND revoked_at IS NULL').run(Date.now(),invite.user_id,invite.token_hash);db.prepare('INSERT INTO sessions(token_hash,user_id,device_id,expires_at) VALUES (?,?,?,?)').run(hash(sessionToken),invite.user_id,deviceId,Date.now()+maxAge*1000);db.exec('COMMIT');auditStaff(restaurant.id,invite.user_id,'credential.activated',invite.user_id,{deviceId});
            const secure=req.socket.encrypted||req.headers['x-forwarded-proto']==='https'?' Secure;':'';res.writeHead(200,{'content-type':'application/json; charset=utf-8','set-cookie':[`mesaflow_session=${encodeURIComponent(sessionToken)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge};${secure}`,`mesaflow_device=${encodeURIComponent(deviceToken)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${deviceAge};${secure}`],'cache-control':'no-store'});return res.end(JSON.stringify({user:{id:invite.user_id,name:invite.display_name,role:invite.role},restaurant:{name:restaurant.name,slug:restaurant.slug}}));
          }catch(error){db.exec('ROLLBACK');throw error;}
        }
        if(m[2]==='logout'&&req.method==='POST') { const token=cookie(req,'mesaflow_session'); if(token) db.prepare('DELETE FROM sessions WHERE token_hash=?').run(hash(decodeURIComponent(token)));res.writeHead(204,{'set-cookie':'mesaflow_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0'});return res.end(); }

        if(m[2].startsWith('staff')) {
          const sub=m[2].slice('staff'.length),user=requireStaff(req,res,restaurant); if(!user) return;
          const requiredPermission=sub==='/qr-settings'||sub==='/brand'?'manageSettings':sub==='/products'||/^\/products\//.test(sub)?'manageProducts':sub==='/promotions'||/^\/promotions\//.test(sub)?'managePromotions':sub==='/users'||/^\/users\//.test(sub)||sub==='/roles'||/^\/roles\//.test(sub)||/^\/devices\//.test(sub)?'manageTeam':sub==='/tables'||/^\/cards\/\d+$/.test(sub)||/^\/cards\/\d+\/active$/.test(sub)||/^\/cards\/\d+\/qr\.svg$/.test(sub)||/^\/tables\/\d+\/qr\.svg$/.test(sub)?'manageTables':null;
          if(requiredPermission&&!can(user,requiredPermission))return fail(res,403,'Sem permissão para esta função');
          if(req.method==='PATCH'&&sub==='/kitchen-grouping') {
            if(!can(user,'kitchenQueue')&&!can(user,'manageSettings'))return fail(res,403,'Sem permissão para alterar o agrupamento da cozinha');
            const input=await body(req);if(typeof input.enabled!=='boolean')return fail(res,400,'Informe se o agrupamento ficará ligado ou desligado');
            db.prepare(`INSERT INTO kitchen_grouping_settings(restaurant_id,enabled,updated_by,updated_at) VALUES (?,?,?,CURRENT_TIMESTAMP)
              ON CONFLICT(restaurant_id) DO UPDATE SET enabled=excluded.enabled,updated_by=excluded.updated_by,updated_at=CURRENT_TIMESTAMP`).run(restaurant.id,Number(input.enabled),user.id);
            publishKitchenGroupingChange(restaurant.id);return send(res,200,{ok:true,enabled:input.enabled});
          }
          const groupingProductMatch=sub.match(/^\/kitchen-grouping\/products\/(\d+)$/);
          if(req.method==='PATCH'&&groupingProductMatch) {
            if(!can(user,'manageSettings'))return fail(res,403,'Somente a gerência pode configurar produtos agrupáveis');
            const input=await body(req);if(typeof input.enabled!=='boolean')return fail(res,400,'Informe se o produto pode ser agrupado');
            const product=db.prepare("SELECT id FROM products WHERE id=? AND restaurant_id=? AND kind='menu'").get(Number(groupingProductMatch[1]),restaurant.id);if(!product)return fail(res,404,'Produto de cardápio não encontrado');
            db.prepare(`INSERT INTO kitchen_grouping_products(restaurant_id,product_id,enabled,updated_by,updated_at) VALUES (?,?,?,?,CURRENT_TIMESTAMP)
              ON CONFLICT(restaurant_id,product_id) DO UPDATE SET enabled=excluded.enabled,updated_by=excluded.updated_by,updated_at=CURRENT_TIMESTAMP`).run(restaurant.id,product.id,Number(input.enabled),user.id);
            publishKitchenGroupingChange(restaurant.id);return send(res,200,{ok:true,productId:product.id,enabled:input.enabled});
          }
          if(req.method==='POST'&&sub==='/kitchen-grouping/recommendations') {
            if(!can(user,'kitchenQueue'))return fail(res,403,'Somente a cozinha pode enviar recomendações');
            const input=await body(req),productId=Number(input.productId);if(!Number.isInteger(productId)||typeof input.enabled!=='boolean'||input.reason!=null&&typeof input.reason!=='string')return fail(res,400,'Produto ou recomendação inválidos');
            const product=db.prepare("SELECT id FROM products WHERE id=? AND restaurant_id=? AND kind='menu'").get(productId,restaurant.id);if(!product)return fail(res,404,'Produto de cardápio não encontrado');
            const current=db.prepare('SELECT enabled FROM kitchen_grouping_products WHERE restaurant_id=? AND product_id=?').get(restaurant.id,product.id);if(Boolean(current?.enabled)===input.enabled)return fail(res,409,'O produto já está nessa configuração');
            try {
              const created=db.prepare(`INSERT INTO kitchen_grouping_recommendations(restaurant_id,product_id,requested_enabled,reason,requested_by)
                VALUES (?,?,?,?,?)`).run(restaurant.id,product.id,Number(input.enabled),String(input.reason??'').trim().slice(0,500),user.id);
              publishKitchenGroupingChange(restaurant.id);return send(res,201,{id:Number(created.lastInsertRowid)});
            } catch { return fail(res,409,'Já existe uma recomendação pendente para esse produto'); }
          }
          const groupingRecommendationMatch=sub.match(/^\/kitchen-grouping\/recommendations\/(\d+)$/);
          if(req.method==='PATCH'&&groupingRecommendationMatch) {
            if(!can(user,'manageSettings'))return fail(res,403,'Somente a gerência pode decidir recomendações');
            const input=await body(req);if(!['approved','rejected'].includes(input.decision))return fail(res,400,'Decisão inválida');
            const recommendation=db.prepare("SELECT * FROM kitchen_grouping_recommendations WHERE id=? AND restaurant_id=? AND status='pending'").get(Number(groupingRecommendationMatch[1]),restaurant.id);if(!recommendation)return fail(res,404,'Recomendação pendente não encontrada');
            db.exec('BEGIN IMMEDIATE');try {
              if(input.decision==='approved')db.prepare(`INSERT INTO kitchen_grouping_products(restaurant_id,product_id,enabled,updated_by,updated_at) VALUES (?,?,?,?,CURRENT_TIMESTAMP)
                ON CONFLICT(restaurant_id,product_id) DO UPDATE SET enabled=excluded.enabled,updated_by=excluded.updated_by,updated_at=CURRENT_TIMESTAMP`).run(restaurant.id,recommendation.product_id,recommendation.requested_enabled,user.id);
              db.prepare("UPDATE kitchen_grouping_recommendations SET status=?,reviewed_by=?,reviewed_at=CURRENT_TIMESTAMP WHERE id=? AND status='pending'").run(input.decision,user.id,recommendation.id);
              db.exec('COMMIT');
            } catch(error) { db.exec('ROLLBACK');throw error; }
            publishKitchenGroupingChange(restaurant.id);return send(res,200,{ok:true,decision:input.decision});
          }
          if(req.method==='GET'&&(m=sub.match(/^\/tables\/(\d+)\/qr\.svg$/))) {

            if(db.prepare('SELECT qr_mode FROM restaurant_qr_settings WHERE restaurant_id=?').get(restaurant.id)?.qr_mode==='cards')return fail(res,409,'Este restaurante usa cartões QR');
            const table=db.prepare('SELECT number,table_token FROM dining_tables WHERE restaurant_id=? AND id=? AND active=1').get(restaurant.id,Number(m[1]));if(!table)return fail(res,404,'Mesa não encontrada');
            const base=requestBaseUrl(req);
            const target=`${base}/r/${encodeURIComponent(restaurant.slug)}/mesa-fixa/${encodeURIComponent(table.table_token)}`;
            const svg=await QRCode.toString(target,{type:'svg',width:320,margin:2,errorCorrectionLevel:'M',color:{dark:'#10100f',light:'#ffffff'}});
            res.writeHead(200,{'content-type':'image/svg+xml; charset=utf-8','cache-control':'private, no-store','x-content-type-options':'nosniff','x-qr-target':target});return res.end(svg);
          }
          const cardQrMatch=sub.match(/^\/cards\/(\d+)\/qr\.svg$/);
          if(req.method==='GET'&&cardQrMatch) {

            if(db.prepare('SELECT qr_mode FROM restaurant_qr_settings WHERE restaurant_id=?').get(restaurant.id)?.qr_mode!=='cards')return fail(res,409,'Este restaurante usa QR fixo por mesa');
            const card=db.prepare('SELECT token,code,active,archived_at FROM physical_cards WHERE id=? AND restaurant_id=?').get(Number(cardQrMatch[1]),restaurant.id);if(!card||!card.active||card.archived_at)return fail(res,404,'Cartão nao encontrado');
            const base=requestBaseUrl(req);const target=`${base}/r/${encodeURIComponent(restaurant.slug)}/cartao/${encodeURIComponent(card.token)}`;
            const svg=await QRCode.toString(target,{type:'svg',width:320,margin:2,errorCorrectionLevel:'M',color:{dark:'#10100f',light:'#ffffff'}});res.writeHead(200,{'content-type':'image/svg+xml; charset=utf-8','cache-control':'private, no-store','x-content-type-options':'nosniff','x-qr-target':target});return res.end(svg);
          }
          if(req.method==='GET'&&sub==='/state') {
            applyActivePromotionsToOpenTabs(restaurant.id);
            const state=safeRestaurantState(restaurant.id),permissions=effectivePermissions(user),currentUser={id:user.id,name:user.display_name,role:user.role,roleName:db.prepare('SELECT name FROM staff_roles WHERE id=?').get(user.role_id)?.name||user.role,permissions};
            if(permissions.manageSettings)state.kitchenGrouping.recommendations=db.prepare(`SELECT r.id,r.product_id AS productId,p.name AS productName,r.requested_enabled AS requestedEnabled,r.reason,r.created_at AS createdAt,u.display_name AS requestedByName
              FROM kitchen_grouping_recommendations r JOIN products p ON p.id=r.product_id JOIN users u ON u.id=r.requested_by
              WHERE r.restaurant_id=? AND r.status='pending' ORDER BY r.created_at,r.id`).all(restaurant.id).map(row=>({...row,requestedEnabled:Boolean(row.requestedEnabled)}));
            if(can(user,'manageTeam'))return send(res,200,{...state,currentUser,kitchenGrouping:permissions.kitchenQueue||permissions.manageSettings?state.kitchenGrouping:null,tables:permissions.viewOpenTabs||permissions.manageTables?state.tables:[],tabs:state.tabs.filter(tab=>tab.status==='open'?permissions.viewOpenTabs:permissions.viewClosedTabs),categories:permissions.manageProducts||permissions.managePromotions||permissions.manageSettings?state.categories:[],products:permissions.manageProducts||permissions.managePromotions||permissions.manageSettings?state.products:[],promotions:permissions.managePromotions?state.promotions:[],orders:permissions.kitchenQueue?state.orders.filter(order=>!['served','cancelled'].includes(order.status)):state.orders.filter(order=>state.tabs.filter(tab=>tab.status==='open'?permissions.viewOpenTabs:permissions.viewClosedTabs).some(tab=>tab.id===order.tab_id)),calls:permissions.viewCalls||permissions.manageCalls?state.calls:[],arrivals:permissions.viewArrivals||permissions.manageArrivals?state.arrivals:[],qrSettings:permissions.manageSettings?state.qrSettings:null,cards:permissions.openTabs?state.cards:[],staff:state.staff.map(({permissions_json,...member})=>{const full=db.prepare('SELECT u.role_id,u.additional_permissions_json,u.credential_ready,u.invite_required,u.full_name FROM users u WHERE u.id=?').get(member.id);return {...member,...full,credentialReady:Boolean(full.credential_ready),inviteRequired:Boolean(full.invite_required),additionalPermissions:JSON.parse(full.additional_permissions_json||'[]'),roleName:db.prepare('SELECT name FROM staff_roles WHERE id=?').get(full.role_id)?.name||member.role,permissions:effectivePermissions({...member,...full})};}),roles:db.prepare('SELECT id,name,role_key,legacy_role,protected,active FROM staff_roles WHERE restaurant_id=? ORDER BY protected DESC,name').all(restaurant.id).map(role=>({...role,permissions:db.prepare('SELECT permission_key FROM staff_role_permissions WHERE role_id=?').all(role.id).map(row=>row.permission_key)})),permissionCatalog:staffPermissionCatalog,devices:db.prepare(`SELECT d.id,d.user_id,d.label,d.active,d.created_at,d.last_seen_at,d.revoked_at FROM staff_devices d WHERE d.restaurant_id=? ORDER BY d.created_at DESC`).all(restaurant.id)});
            const tabs=state.tabs.filter(tab=>tab.status==='open'?permissions.viewOpenTabs:permissions.viewClosedTabs),tabIds=new Set(tabs.map(tab=>tab.id));
            const orders=permissions.kitchenQueue?state.orders.filter(order=>!['served','cancelled'].includes(order.status)):state.orders.filter(order=>tabIds.has(order.tab_id));
            return send(res,200,{restaurant:state.restaurant,tables:state.tables,tabs,categories:state.categories,products:state.products,promotions:state.promotions,orders,calls:permissions.viewCalls||permissions.manageCalls?state.calls.filter(call=>tabIds.has(call.tab_id)):[],arrivals:permissions.viewArrivals||permissions.manageArrivals?state.arrivals.filter(arrival=>tabIds.has(arrival.tab_id)):[],qrSettings:state.qrSettings,cards:permissions.openTabs?state.cards:[],kitchenGrouping:permissions.kitchenQueue||permissions.manageSettings?state.kitchenGrouping:null,currentUser});
          }
          if(req.method==='POST'&&sub==='/roles') {
            if(!can(user,'manageTeam'))return fail(res,403,'Sem permissão para gerenciar cargos');const input=await body(req),name=String(input.name??'').trim().slice(0,50),keys=Array.isArray(input.permissions)?[...new Set(input.permissions.filter(key=>key in staffPermissionCatalog))]:[];
            if(name.length<2||!keys.length)return fail(res,400,'Informe um nome e ao menos uma permissão');const legacyRole=keys.includes('kitchenQueue')&&!keys.includes('viewOpenTabs')?'kitchen':'server';
            try{const id=Number(db.prepare('INSERT INTO staff_roles(restaurant_id,role_key,name,legacy_role) VALUES (?,?,?,?)').run(restaurant.id,`custom-${randomBytes(10).toString('hex')}`,name,legacyRole).lastInsertRowid);const add=db.prepare('INSERT INTO staff_role_permissions(role_id,permission_key) VALUES (?,?)');for(const key of keys)add.run(id,key);auditStaff(restaurant.id,user.id,'role.created',null,{roleId:id,name,permissions:keys});return send(res,201,{id});}catch{return fail(res,409,'Já existe um cargo com esse nome');}
          }
          const roleMatch=sub.match(/^\/roles\/(\d+)$/);
          if(req.method==='PATCH'&&roleMatch) {
            if(!can(user,'manageTeam'))return fail(res,403,'Sem permissão para gerenciar cargos');const input=await body(req),role=db.prepare('SELECT * FROM staff_roles WHERE id=? AND restaurant_id=? AND active=1').get(Number(roleMatch[1]),restaurant.id);if(!role)return fail(res,404,'Cargo não encontrado');
            const name=String(input.name??role.name).trim().slice(0,50),keys=Array.isArray(input.permissions)?[...new Set(input.permissions.filter(key=>key in staffPermissionCatalog))]:null;if(name.length<2||keys&&!keys.length)return fail(res,400,'Informe um nome e ao menos uma permissão');if(role.protected&&keys&&!Object.keys(staffPermissionCatalog).every(key=>keys.includes(key)))return fail(res,409,'O cargo de gerente precisa manter todas as permissões');
            try{db.prepare('UPDATE staff_roles SET name=? WHERE id=?').run(name,role.id);if(keys){db.prepare('DELETE FROM staff_role_permissions WHERE role_id=?').run(role.id);const add=db.prepare('INSERT INTO staff_role_permissions(role_id,permission_key) VALUES (?,?)');for(const key of keys)add.run(role.id,key);}auditStaff(restaurant.id,user.id,'role.updated',null,{roleId:role.id,name,permissions:keys});return send(res,200,{ok:true});}catch{return fail(res,409,'Já existe um cargo com esse nome');}
          }
          if(req.method==='DELETE'&&roleMatch) {
            if(!can(user,'manageTeam'))return fail(res,403,'Sem permissão para gerenciar cargos');const role=db.prepare('SELECT id,protected FROM staff_roles WHERE id=? AND restaurant_id=? AND active=1').get(Number(roleMatch[1]),restaurant.id);if(!role)return fail(res,404,'Cargo não encontrado');if(role.protected)return fail(res,409,'Cargo protegido do sistema');if(db.prepare('SELECT 1 FROM users WHERE role_id=? AND active=1').get(role.id))return fail(res,409,'Atribua outro cargo antes de arquivar');db.prepare('UPDATE staff_roles SET active=0 WHERE id=?').run(role.id);auditStaff(restaurant.id,user.id,'role.archived',null,{roleId:role.id});return send(res,200,{ok:true});
          }
          const managedInviteMatch=sub.match(/^\/users\/(\d+)\/invite$/);
          if(req.method==='POST'&&managedInviteMatch) {
            if(!can(user,'manageTeam'))return fail(res,403,'Sem permissão para gerenciar equipe');const target=db.prepare('SELECT id,active FROM users WHERE id=? AND restaurant_id=?').get(Number(managedInviteMatch[1]),restaurant.id);if(!target||!target.active)return fail(res,404,'Funcionário não encontrado');
            const token=randomBytes(32).toString('base64url'),now=Date.now();db.exec('BEGIN IMMEDIATE');try{db.prepare('UPDATE staff_invites SET revoked_at=? WHERE user_id=? AND consumed_at IS NULL AND revoked_at IS NULL').run(now,target.id);db.prepare('UPDATE staff_devices SET active=0,revoked_at=CURRENT_TIMESTAMP,revoked_by=? WHERE user_id=? AND active=1').run(user.id,target.id);db.prepare('DELETE FROM sessions WHERE user_id=?').run(target.id);db.prepare('UPDATE users SET credential_ready=0,invite_required=1,password_salt=NULL,password_hash=NULL WHERE id=?').run(target.id);db.prepare('INSERT INTO staff_invites(token_hash,restaurant_id,user_id,issued_by,purpose,created_at,expires_at) VALUES (?,?,?,?,?,?,?)').run(hash(token),restaurant.id,target.id,user.id,'activate',now,now+24*60*60*1000);db.exec('COMMIT');auditStaff(restaurant.id,user.id,'credential.reissued',target.id);}catch(error){db.exec('ROLLBACK');throw error;}
            const base=requestBaseUrl(req);const activationUrl=`${base}/r/${encodeURIComponent(restaurant.slug)}/equipe?invite=${encodeURIComponent(token)}`;return send(res,201,{activationUrl,qrDataUrl:await QRCode.toDataURL(activationUrl,{width:360,margin:2,errorCorrectionLevel:'M'}),expiresAt:now+24*60*60*1000});
          }
          const managedDeviceMatch=sub.match(/^\/devices\/(\d+)\/revoke$/);
          if(req.method==='POST'&&managedDeviceMatch) {
            if(!can(user,'manageTeam'))return fail(res,403,'Sem permissão para gerenciar dispositivos');const device=db.prepare('SELECT id FROM staff_devices WHERE id=? AND restaurant_id=? AND active=1').get(Number(managedDeviceMatch[1]),restaurant.id);if(!device)return fail(res,404,'Dispositivo não encontrado');db.prepare('UPDATE staff_devices SET active=0,revoked_at=CURRENT_TIMESTAMP,revoked_by=? WHERE id=?').run(user.id,device.id);db.prepare('DELETE FROM sessions WHERE device_id=?').run(device.id);auditStaff(restaurant.id,user.id,'device.revoked',null,{deviceId:device.id});return send(res,200,{ok:true});
          }
          const managedUserMatch=sub.match(/^\/users\/(\d+)$/);
          if(req.method==='PATCH'&&managedUserMatch) {
            if(!can(user,'manageTeam'))return fail(res,403,'Sem permissão para gerenciar equipe');const input=await body(req),target=db.prepare('SELECT id,role,active FROM users WHERE id=? AND restaurant_id=?').get(Number(managedUserMatch[1]),restaurant.id),role=db.prepare('SELECT * FROM staff_roles WHERE id=? AND restaurant_id=? AND active=1').get(Number(input.roleId),restaurant.id);
            if(!target)return fail(res,404,'Funcionário não encontrado');if(!role)return fail(res,400,'Cargo inválido');if(role.protected&&user.role!=='manager')return fail(res,403,'Somente a gerência pode atribuir cargo gerente');if(target.role==='manager'&&!role.protected&&target.active&&db.prepare("SELECT COUNT(*) AS n FROM users WHERE restaurant_id=? AND active=1 AND role='manager'").get(restaurant.id).n<=1)return fail(res,409,'Mantenha ao menos uma gerência ativa');
            const requested=Array.isArray(input.additionalPermissions)?[...new Set(input.additionalPermissions.filter(key=>key in staffPermissionCatalog))]:null;let additions=requested;if(!additions){try{additions=JSON.parse(db.prepare('SELECT additional_permissions_json FROM users WHERE id=?').get(target.id).additional_permissions_json||'[]');}catch{additions=[];}}
            if(role.protected)additions=[];db.prepare('UPDATE users SET role=?,role_id=?,additional_permissions_json=? WHERE id=? AND restaurant_id=?').run(role.legacy_role,role.id,JSON.stringify(additions),target.id,restaurant.id);auditStaff(restaurant.id,user.id,'staff.access_updated',target.id,{roleId:role.id,additionalPermissions:additions});return send(res,200,{ok:true});
          }
          if(req.method==='POST'&&sub==='/users') {
            if(!can(user,'manageTeam'))return fail(res,403,'Sem permissão para gerenciar equipe');const input=await body(req),username=String(input.username??'').trim().toLowerCase(),name=String(input.displayName??'').trim(),fullName=String(input.fullName??'').trim(),role=db.prepare('SELECT * FROM staff_roles WHERE id=? AND restaurant_id=? AND active=1').get(Number(input.roleId),restaurant.id);
            if(!/^[a-z0-9._-]{2,32}$/.test(username)||!name||!fullName||!role)return fail(res,400,'Informe nome completo, nome na equipe, usuário de acesso e cargo');if(role.protected&&user.role!=='manager')return fail(res,403,'Somente a gerência pode criar outra conta gerente');const salt=randomBytes(16).toString('hex'),hashPin=scryptSync(randomBytes(24).toString('hex'),salt,64).toString('hex');
            try{const id=Number(db.prepare('INSERT INTO users(restaurant_id,username,display_name,full_name,role,role_id,pin_salt,pin_hash,invite_required) VALUES (?,?,?,?,?,?,?,?,1)').run(restaurant.id,username,name,fullName,role.legacy_role,role.id,salt,hashPin).lastInsertRowid),token=randomBytes(32).toString('base64url'),now=Date.now();db.prepare('INSERT INTO staff_invites(token_hash,restaurant_id,user_id,issued_by,purpose,created_at,expires_at) VALUES (?,?,?,?,?,?,?)').run(hash(token),restaurant.id,id,user.id,'activate',now,now+24*60*60*1000);const base=requestBaseUrl(req);const activationUrl=`${base}/r/${encodeURIComponent(restaurant.slug)}/equipe?invite=${encodeURIComponent(token)}`;auditStaff(restaurant.id,user.id,'staff.created',id,{roleId:role.id});return send(res,201,{id,activationUrl,qrDataUrl:await QRCode.toDataURL(activationUrl,{width:360,margin:2,errorCorrectionLevel:'M'}),expiresAt:now+24*60*60*1000});}catch{return fail(res,409,'Usuário já existe neste restaurante');}
          }
          if(req.method==='POST'&&sub==='/cards') {
            if(!can(user,'manageTables'))return fail(res,403,'Somente gerente');
            if(db.prepare('SELECT qr_mode FROM restaurant_qr_settings WHERE restaurant_id=?').get(restaurant.id)?.qr_mode!=='cards')return fail(res,409,'Ative o modo cartões antes de cadastrar');
            const input=await body(req),count=Number(input.count),prefix=String(input.prefix??'Cartão').trim().slice(0,40);
            if(!Number.isInteger(count)||count<1||count>500)return fail(res,400,'Cadastre entre 1 e 500 cartões por lote');
            const created=[];db.exec('BEGIN IMMEDIATE');try{const add=db.prepare('INSERT INTO physical_cards(restaurant_id,code,token,label,created_by) VALUES (?,?,?,?,?)');for(let i=0;i<count;i++){let code;do{code=`${restaurant.slug.slice(0,3).toUpperCase()}-${randomBytes(4).toString('hex').toUpperCase()}`;}while(db.prepare('SELECT 1 FROM physical_cards WHERE restaurant_id=? AND code=?').get(restaurant.id,code));const result=add.run(restaurant.id,code,randomBytes(32).toString('base64url'),`${prefix} ${code.slice(-4)}`,user.id);created.push(Number(result.lastInsertRowid));}db.exec('COMMIT');}catch(error){db.exec('ROLLBACK');throw error;}return send(res,201,{ids:created,count:created.length});
          }
          if(req.method==='POST'&&sub==='/cards/resolve') {
            if(!can(user,'openTabs'))return fail(res,403,'Sem permissão para abrir comandas');
            if(db.prepare('SELECT qr_mode FROM restaurant_qr_settings WHERE restaurant_id=?').get(restaurant.id)?.qr_mode!=='cards')return fail(res,409,'Este restaurante não usa cartões QR');
            const input=await body(req),token=String(input.token??'').trim();if(!/^[A-Za-z0-9_-]{32,64}$/.test(token))return fail(res,400,'QR de cartão inválido');
            const card=db.prepare('SELECT id,code,label,active,assigned_tab_id,archived_at FROM physical_cards WHERE restaurant_id=? AND token=?').get(restaurant.id,token);
            if(!card||card.archived_at)return fail(res,404,'Cartão não encontrado neste restaurante');if(!card.active)return fail(res,409,'Este cartão está inativo');if(card.assigned_tab_id!==null)return fail(res,409,'Este cartão já está atribuído');
            return send(res,200,{card:{id:card.id,code:card.code,label:card.label}});
          }
          if(req.method==='POST'&&sub==='/cards/assign') {
            if(!can(user,'openTabs'))return fail(res,403,'Sem permissão para abrir comandas');
            if(db.prepare('SELECT qr_mode FROM restaurant_qr_settings WHERE restaurant_id=?').get(restaurant.id)?.qr_mode!=='cards')return fail(res,409,'Este restaurante usa QR fixo por mesa');
            const input=await body(req),ids=Array.isArray(input.cardIds)?[...new Set(input.cardIds.map(Number))]:[],table=db.prepare('SELECT id,number FROM dining_tables WHERE id=? AND restaurant_id=? AND active=1').get(Number(input.tableId),restaurant.id);
            if(!table||!ids.length||ids.length>500||ids.some(id=>!Number.isInteger(id)||id<1))return fail(res,400,'Escolha uma mesa e de 1 a 500 cartões');
            const tabs=[];db.exec('BEGIN IMMEDIATE');try{const cards=db.prepare(`SELECT id,code,label FROM physical_cards WHERE restaurant_id=? AND active=1 AND archived_at IS NULL AND assigned_tab_id IS NULL AND id IN (${ids.map(()=>'?').join(',')})`).all(restaurant.id,...ids);if(cards.length!==ids.length){db.exec('ROLLBACK');return fail(res,409,'Um ou mais cartões nao estao disponiveis');}const addTab=db.prepare('INSERT INTO tabs(restaurant_id,table_id,code,customer_token,customer_access_code,label,opened_by) VALUES (?,?,?,?,?,?,?)'),assign=db.prepare('INSERT INTO physical_card_assignments(restaurant_id,card_id,tab_id,table_id,assigned_by) VALUES (?,?,?,?,?)');for(const card of cards){let code;do{code=`${restaurant.slug.slice(0,3).toUpperCase()}-${randomBytes(4).toString('hex').toUpperCase()}`;}while(db.prepare('SELECT 1 FROM tabs WHERE code=?').get(code));const token=randomBytes(32).toString('base64url'),result=addTab.run(restaurant.id,table.id,code,token,makeCustomerAccessCode(),card.label||`Mesa ${table.number}`,user.id),tabId=Number(result.lastInsertRowid);db.prepare('UPDATE physical_cards SET assigned_tab_id=? WHERE id=?').run(tabId,card.id);assign.run(restaurant.id,card.id,tabId,table.id,user.id);tabs.push({id:tabId,code,cardId:card.id});}db.exec('COMMIT');}catch(error){db.exec('ROLLBACK');throw error;}return send(res,201,{tabs});
          }
          const cardArchiveMatch=sub.match(/^\/cards\/(\d+)$/);
          if(req.method==='DELETE'&&cardArchiveMatch) {
            if(!can(user,'manageTables'))return fail(res,403,'Somente gerente');const card=db.prepare('SELECT id,active,assigned_tab_id FROM physical_cards WHERE id=? AND restaurant_id=? AND archived_at IS NULL').get(Number(cardArchiveMatch[1]),restaurant.id);if(!card)return fail(res,404,'Cartão não encontrado');if(card.active)return fail(res,409,'Desative o cartão antes de arquivar');if(card.assigned_tab_id!==null)return fail(res,409,'Libere o vínculo do cartão antes de arquivar');db.prepare('UPDATE physical_cards SET archived_at=CURRENT_TIMESTAMP WHERE id=? AND restaurant_id=? AND archived_at IS NULL').run(card.id,restaurant.id);return send(res,200,{ok:true});
          }
          if((m=sub.match(/^\/cards\/(\d+)\/active$/))&&req.method==='PATCH') {
            if(!hasAdminAccess(user))return fail(res,403,'Sem permissão de gestão');const input=await body(req),card=db.prepare('SELECT id,assigned_tab_id FROM physical_cards WHERE id=? AND restaurant_id=? AND archived_at IS NULL').get(Number(m[1]),restaurant.id);if(!card)return fail(res,404,'Cartão nao encontrado');if(input.active===false&&card.assigned_tab_id&&db.prepare("SELECT 1 FROM tabs WHERE id=? AND status='open'").get(card.assigned_tab_id))return fail(res,409,'Desvincule o cartao ao finalizar a comanda');db.prepare('UPDATE physical_cards SET active=? WHERE id=?').run(input.active===false?0:1,card.id);return send(res,200,{ok:true});
          }
          if(req.method==='POST'&&sub==='/tabs') {
            if(!can(user,'openTabs'))return fail(res,403,'Sem permissão para abrir comandas'); const input=await body(req),table=db.prepare('SELECT * FROM dining_tables WHERE id=? AND restaurant_id=? AND active=1').get(Number(input.tableId),restaurant.id);
            if(!table) return fail(res,400,'Mesa inválida'); const code=`${restaurant.slug.slice(0,3).toUpperCase()}-${randomBytes(3).toString('hex').toUpperCase()}`;
            const result=db.prepare('INSERT INTO tabs(restaurant_id,table_id,code,customer_token,customer_access_code,label,festival_guests,opened_by) VALUES (?,?,?,?,?,?,?,?)')
              .run(restaurant.id,table.id,code,randomBytes(32).toString('base64url'),makeCustomerAccessCode(),String(input.label??`Mesa ${table.number}`).slice(0,80),0,user.id);
            if(Number(input.festivalGuests)>0) db.prepare('UPDATE tabs SET festival_guests=? WHERE id=?').run(Math.min(20,Number(input.festivalGuests)),Number(result.lastInsertRowid));
            return send(res,201,{id:Number(result.lastInsertRowid),code});
          }
          if(req.method==='POST'&&sub==='/orders') {
            if(!can(user,'placeOrders')) return fail(res,403,'Perfil sem permissão para lançar pedidos'); const input=await body(req),tab=db.prepare('SELECT * FROM tabs WHERE restaurant_id=? AND id=?').get(restaurant.id,Number(input.tabId));
            if(!tab||tab.status!=='open') return fail(res,404,'Comanda aberta não encontrada');applyActivePromotionsToOpenTabs(restaurant.id,user.id);const orderId=addOrder({restaurantId:restaurant.id,tabId:tab.id,items:input.items,source:'server',actorId:user.id});publishOrderChange(restaurant.id,tab.id);return send(res,201,{orderId});
          }
          if(req.method==='PATCH'&&(m= sub.match(/^\/orders\/(\d+)$/))) {
            const input=await body(req),orderId=Number(m[1]);
            if(input.status==='cancelled'&&!can(user,'cancelOrders'))return fail(res,403,'Sem permissão para cancelar pedidos');
            if(!['new','preparing','ready','served','cancelled'].includes(input.status)) return fail(res,400,'Estado inválido');
            if(input.status==='served'&&!can(user,'markOrdersServed'))return fail(res,403,'Sem permissão para confirmar entregas');
            if(input.status!=='cancelled'&&!can(user,'updateOrderStatus')&&!can(user,'advanceOrders')&&!(input.status==='served'&&can(user,'markOrdersServed')))return fail(res,403,'Sem permissão para atualizar pedidos');
            const order=db.prepare("SELECT o.id,o.status,o.tab_id,t.status AS tab_status FROM orders o JOIN tabs t ON t.id=o.tab_id WHERE o.id=? AND o.restaurant_id=?").get(orderId,restaurant.id);if(!order)return fail(res,404,'Pedido não encontrado');if(order.tab_status==='closed'&&!can(user,'viewClosedTabs')&&!can(user,'finalizeTabs'))return fail(res,404,'Pedido não encontrado');
            if(input.status==='served'&&order.status!=='ready'&&!can(user,'updateOrderStatus'))return fail(res,403,'O pedido precisa estar pronto para confirmar a entrega');
            if(input.status!=='cancelled'&&input.status!=='served'&&can(user,'advanceOrders')&&!can(user,'updateOrderStatus')&&{new:'preparing',preparing:'ready'}[order.status]!==input.status)return fail(res,403,'Transição de preparo não permitida');
            if(input.status==='cancelled') {
              const festivalOrder=db.prepare(`SELECT COALESCE(SUM(i.quantity),0) AS count FROM order_items i JOIN products p ON p.id=i.product_id WHERE i.order_id=? AND p.kind='festival'`).get(orderId).count;
              if(festivalOrder) {
                const tabId=db.prepare('SELECT tab_id FROM orders WHERE id=?').get(orderId).tab_id;
                const current=db.prepare('SELECT festival_guests FROM tabs WHERE id=?').get(tabId).festival_guests;
                const proposedGuests=Math.max(0,current-festivalOrder);
                const benefits=db.prepare("SELECT id,benefit_per_guest FROM promotions WHERE restaurant_id=? AND kind='festival_benefit'").all(restaurant.id);
                for(const benefit of benefits) {
                  const gifted=db.prepare(`SELECT COALESCE(SUM(i.promo_free_quantity+i.promo_discount_quantity),0) AS count FROM order_items i JOIN orders o ON o.id=i.order_id
                    WHERE o.tab_id=? AND o.id!=? AND o.status!='cancelled' AND i.product_id IN
                    (SELECT product_id FROM promotion_products WHERE promotion_id=?)`).get(tabId,orderId,benefit.id).count;
                  if(gifted>proposedGuests*benefit.benefit_per_guest) return fail(res,409,'Cancele ou ajuste os itens promocionais antes de remover participantes do festival');
                }
              }
            }
            db.prepare('UPDATE orders SET status=?,updated_at=CURRENT_TIMESTAMP WHERE id=?').run(input.status,orderId);
            if(input.status==='cancelled') {
              const tabId=db.prepare('SELECT tab_id FROM orders WHERE id=?').get(orderId).tab_id;
              const guests=db.prepare(`SELECT COALESCE(SUM(i.quantity),0) AS n FROM order_items i JOIN products p ON p.id=i.product_id
                JOIN orders o ON o.id=i.order_id WHERE o.tab_id=? AND o.status!='cancelled' AND p.kind='festival'`).get(tabId).n;
              db.prepare('UPDATE tabs SET festival_guests=? WHERE id=?').run(guests,tabId);
            }
            db.prepare('INSERT INTO order_history(restaurant_id,order_id,actor_id,action,details_json) VALUES (?,?,?,?,?)').run(restaurant.id,orderId,user.id,'status_changed',JSON.stringify({status:input.status}));
            publishOrderChange(restaurant.id,order.tab_id);return send(res,200,{ok:true});
          }
          if(req.method==='PATCH'&&(m=sub.match(/^\/calls\/(\d+)\/(claim|done)$/))) {
            if(!can(user,'manageCalls'))return fail(res,403,'Sem permissão para gerenciar chamados');
            const callId=Number(m[1]),action=m[2],call=db.prepare('SELECT id,tab_id FROM service_calls WHERE id=? AND restaurant_id=? AND status!=\'done\'').get(callId,restaurant.id);
            if(!call)return fail(res,404,'Chamada não encontrada'); db.prepare(`UPDATE service_calls SET status=?,claimed_by=?,updated_at=CURRENT_TIMESTAMP WHERE id=?`)
              .run(action==='done'?'done':'claimed',user.id,callId); publishCallChange(restaurant.id,call.tab_id);return send(res,200,{ok:true});
          }
          if(req.method==='PATCH'&&(m=sub.match(/^\/arrivals\/(\d+)\/done$/))) {

            const arrival=db.prepare("SELECT id,tab_id FROM table_arrivals WHERE id=? AND restaurant_id=? AND status='open'").get(Number(m[1]),restaurant.id);
            if(!arrival)return fail(res,404,'Chegada não encontrada ou já atendida');
            db.prepare("UPDATE table_arrivals SET status='done',close_reason='staff_acknowledged',closed_by=?,closed_at=CURRENT_TIMESTAMP WHERE id=?").run(user.id,arrival.id);
            publishCallChange(restaurant.id,arrival.tab_id);return send(res,200,{ok:true});
          }
          if(req.method==='PATCH'&&sub==='/tab') {
            if(!can(user,'finalizeTabs'))return fail(res,403,'Sem permissão para finalizar ou reabrir comandas'); const input=await body(req);if(!['closed','open'].includes(input.status))return fail(res,400,'Ação de comanda inválida');const tab=db.prepare('SELECT * FROM tabs WHERE id=? AND restaurant_id=?').get(Number(input.id),restaurant.id);
            if(!tab)return fail(res,404,'Comanda não encontrada'); if(input.status==='closed') {
              const activeOrders=db.prepare("SELECT id,status FROM orders WHERE tab_id=? AND status IN ('new','preparing','ready')").all(tab.id);
              db.prepare("UPDATE service_calls SET status='done',claimed_by=?,updated_at=CURRENT_TIMESTAMP WHERE tab_id=? AND status!='done'").run(user.id,tab.id);
              db.prepare("UPDATE tabs SET status='closed',closed_at=CURRENT_TIMESTAMP WHERE id=?").run(tab.id);
              db.prepare('UPDATE physical_card_assignments SET released_by=?,released_at=CURRENT_TIMESTAMP,release_reason=? WHERE tab_id=? AND released_at IS NULL').run(user.id,String(input.reason||'tab_closed').slice(0,80),tab.id);db.prepare('UPDATE physical_cards SET assigned_tab_id=NULL WHERE assigned_tab_id=?').run(tab.id);
              if(!db.prepare("SELECT 1 FROM tabs WHERE table_id=? AND status='open'").get(tab.table_id))db.prepare('DELETE FROM table_qr_overrides WHERE table_id=?').run(tab.table_id);
              return send(res,200,{ok:true,warning:activeOrders.length?'Há pedidos ainda ativos na cozinha; eles permanecem na fila para a gerência resolver.':'',activeOrders});
            }
            if(input.status==='open') {if(tab.status==='closed')db.prepare("UPDATE tabs SET status='open',customer_token=?,customer_access_code=?,customer_code_required=0 WHERE id=?").run(randomBytes(32).toString('base64url'),makeCustomerAccessCode(),tab.id);else db.prepare("UPDATE tabs SET status='open' WHERE id=?").run(tab.id);applyActivePromotionsToOpenTabs(restaurant.id,user.id);} return send(res,200,{ok:true});
          }
          if(req.method==='POST'&&sub==='/tab-pending') {
            if(!can(user,'resolveCloseOrders'))return fail(res,403,'Sem permissão para resolver pedidos no fechamento');
            const input=await body(req),tab=db.prepare("SELECT * FROM tabs WHERE id=? AND restaurant_id=? AND status='open'").get(Number(input.tabId),restaurant.id),order=db.prepare("SELECT * FROM orders WHERE id=? AND tab_id=? AND status IN ('new','preparing','ready')").get(Number(input.orderId),tab?.id);
            if(!tab||!order)return fail(res,404,'Comanda ou pedido pendente não encontrado');
            const action=input.action;
            if(action==='served'&&!can(user,'markOrdersServed'))return fail(res,403,'Sem permissão para confirmar entregas');
            const observation=String(input.observation||'').trim().slice(0,500);
            if(action==='served') {db.prepare("UPDATE orders SET status='served',updated_at=CURRENT_TIMESTAMP WHERE id=?").run(order.id);db.prepare('INSERT INTO order_history(restaurant_id,order_id,actor_id,action,details_json) VALUES (?,?,?,?,?)').run(restaurant.id,order.id,user.id,'marked_served_at_close',JSON.stringify({actor:user.display_name,observation}));}
            else if(action==='cancelled') {const reason=String(input.reason||'').trim().slice(0,500);if(reason.length<3)return fail(res,400,'Informe o motivo do cancelamento');db.prepare("UPDATE orders SET status='cancelled',updated_at=CURRENT_TIMESTAMP WHERE id=?").run(order.id);db.prepare('INSERT INTO order_history(restaurant_id,order_id,actor_id,action,details_json) VALUES (?,?,?,?,?)').run(restaurant.id,order.id,user.id,'cancelled_at_close',JSON.stringify({reason,observation,actor:user.display_name}));}
            else if(action==='keep')db.prepare('INSERT INTO order_history(restaurant_id,order_id,actor_id,action,details_json) VALUES (?,?,?,?,?)').run(restaurant.id,order.id,user.id,'kept_pending_at_close',JSON.stringify({actor:user.display_name,observation}));
            else return fail(res,400,'Ação de fechamento inválida');
            publishOrderChange(restaurant.id,tab.id);return send(res,200,{ok:true});
          }
          if(req.method==='POST'&&sub==='/transfer-tab') {
            if(!can(user,'transferTabs'))return fail(res,403,'Sem permissão para transferir comandas');
            const input=await body(req),tab=db.prepare("SELECT * FROM tabs WHERE id=? AND restaurant_id=? AND status='open'").get(Number(input.tabId),restaurant.id),dest=db.prepare('SELECT * FROM dining_tables WHERE id=? AND restaurant_id=? AND active=1').get(Number(input.tableId),restaurant.id);
            if(!tab||!dest)return fail(res,404,'Comanda ou mesa não encontrada');if(tab.table_id===dest.id)return fail(res,400,'Escolha outra mesa');
            const occupied=db.prepare("SELECT id,code,label FROM tabs WHERE restaurant_id=? AND table_id=? AND status='open'").all(restaurant.id,dest.id);if(occupied.length&&!input.confirmOccupied)return send(res,409,{error:'Mesa ocupada; confirme a transferência sem fundir comandas',occupied:occupied.map(x=>({id:x.id,code:x.code,label:x.label}))});
            const from=tab.table_id;db.prepare('INSERT INTO tab_transfers(restaurant_id,tab_id,from_table_id,to_table_id,actor_id) VALUES (?,?,?,?,?)').run(restaurant.id,tab.id,from,dest.id,user.id);db.prepare('UPDATE tabs SET table_id=? WHERE id=?').run(dest.id,tab.id);db.prepare("INSERT INTO order_history(restaurant_id,order_id,actor_id,action,details_json) SELECT ?,o.id,?,'tab_transferred',? FROM orders o WHERE o.tab_id=?").run(restaurant.id,user.id,JSON.stringify({fromTableId:from,toTableId:dest.id,actor:user.display_name}),tab.id);return send(res,200,{ok:true,fromTableId:from,toTableId:dest.id});
          }
          if(req.method==='POST'&&sub==='/combined-summary') {
            if(!can(user,'combinedCharge'))return fail(res,403,'Sem permissão para consultar cobrança conjunta');const input=await body(req),ids=Array.isArray(input.tabIds)?[...new Set(input.tabIds.map(Number))]:[];if(ids.length<2||ids.length>20)return fail(res,400,'Selecione de 2 a 20 comandas');const marks=ids.map(()=>'?').join(','),tabs=db.prepare(`SELECT t.id,t.code,t.label,d.number AS tableNumber FROM tabs t JOIN dining_tables d ON d.id=t.table_id WHERE t.restaurant_id=? AND t.status='open' AND t.id IN (${marks})`).all(restaurant.id,...ids);if(tabs.length!==ids.length)return fail(res,404,'Comanda aberta não encontrada');const result=tabs.map(tab=>{const items=db.prepare("SELECT i.product_name AS name,SUM(i.quantity) AS quantity,i.unit_price_cents AS unitPriceCents,SUM((i.quantity-i.promo_free_quantity-i.promo_discount_quantity)*i.unit_price_cents+i.promo_discount_quantity*COALESCE(i.promo_discount_price_cents,i.unit_price_cents)) AS subtotalCents FROM orders o JOIN order_items i ON i.order_id=o.id WHERE o.tab_id=? AND o.status!='cancelled' GROUP BY i.product_name,i.unit_price_cents").all(tab.id),pendingOrderCount=db.prepare("SELECT COUNT(*) AS count FROM orders WHERE tab_id=? AND status IN ('new','preparing','ready')").get(tab.id).count;return {...tab,items,pendingOrderCount,subtotalCents:items.reduce((s,i)=>s+i.subtotalCents,0)}});return send(res,200,{tabs:result,totalCents:result.reduce((s,t)=>s+t.subtotalCents,0)});
          }
          if(req.method==='POST'&&sub==='/combined-finalize') {
            if(!can(user,'combinedCharge')||!can(user,'finalizeTabs'))return fail(res,403,'Sem permissão para finalizar cobranças conjuntas');
            const input=await body(req),requested=Array.isArray(input.tabIds)?input.tabIds.map(Number):[];if(requested.length<2||requested.length>20||requested.some(id=>!Number.isSafeInteger(id)||id<1))return fail(res,400,'Selecione de 2 a 20 comandas válidas');const ids=[...new Set(requested)];if(ids.length!==requested.length)return fail(res,400,'A lista contém comandas repetidas');
            const marks=ids.map(()=>'?').join(',');db.exec('BEGIN IMMEDIATE');let closedTabs=[],activeOrders=[];
            try{closedTabs=db.prepare(`SELECT id,table_id FROM tabs WHERE restaurant_id=? AND status='open' AND id IN (${marks})`).all(restaurant.id,...ids);if(closedTabs.length!==ids.length){db.exec('ROLLBACK');return fail(res,409,'Uma ou mais comandas já foram finalizadas ou não estão disponíveis');}if(new Set(closedTabs.map(tab=>tab.table_id)).size!==1){db.exec('ROLLBACK');return fail(res,400,'As comandas precisam pertencer à mesma mesa');}activeOrders=db.prepare(`SELECT tab_id,COUNT(*) AS count FROM orders WHERE tab_id IN (${marks}) AND status IN ('new','preparing','ready') GROUP BY tab_id`).all(...ids);if(activeOrders.length&&input.confirmActiveOrders!==true){db.exec('ROLLBACK');return send(res,409,{code:'active_orders_confirmation_required',error:'Há pedidos ativos nas comandas selecionadas.',activeOrders});}const closeCalls=db.prepare("UPDATE service_calls SET status='done',claimed_by=?,updated_at=CURRENT_TIMESTAMP WHERE tab_id=? AND status!='done'"),closeTab=db.prepare("UPDATE tabs SET status='closed',closed_at=CURRENT_TIMESTAMP WHERE id=? AND status='open'"),releaseAssignments=db.prepare('UPDATE physical_card_assignments SET released_by=?,released_at=CURRENT_TIMESTAMP,release_reason=? WHERE tab_id=? AND released_at IS NULL'),releaseCards=db.prepare('UPDATE physical_cards SET assigned_tab_id=NULL WHERE assigned_tab_id=?');for(const tab of closedTabs){closeCalls.run(user.id,tab.id);closeTab.run(tab.id);releaseAssignments.run(user.id,'combined_checkout',tab.id);releaseCards.run(tab.id);}if(!db.prepare("SELECT 1 FROM tabs WHERE table_id=? AND status='open'").get(closedTabs[0].table_id))db.prepare('DELETE FROM table_qr_overrides WHERE table_id=?').run(closedTabs[0].table_id);db.exec('COMMIT');}catch(error){db.exec('ROLLBACK');throw error;}
            for(const tab of closedTabs)publishCallChange(restaurant.id,tab.id);const pendingCount=activeOrders.reduce((sum,order)=>sum+order.count,0);return send(res,200,{closedIds:closedTabs.map(tab=>tab.id),activeOrders,warning:pendingCount?`${pendingCount} pedido(s) ainda ativo(s) permanecem na fila da cozinha.`:''});
          }
          if(req.method==='PATCH'&&sub==='/qr-settings') {
            if(!hasAdminAccess(user))return fail(res,403,'Sem permissão de gestão');const input=await body(req),keys=['show_menu','show_prices','show_items','show_total','allow_orders','allow_calls'];
            if(input.resetTableId){const table=db.prepare('SELECT id FROM dining_tables WHERE id=? AND restaurant_id=?').get(Number(input.resetTableId),restaurant.id);if(!table)return fail(res,404,'Mesa não encontrada');db.prepare('DELETE FROM table_qr_overrides WHERE table_id=?').run(table.id);return send(res,200,{ok:true});}
            const values=keys.map(key=>input[key]===true||input[key]===1?1:0);
            if(input.tableId){const table=db.prepare('SELECT id FROM dining_tables WHERE id=? AND restaurant_id=?').get(Number(input.tableId),restaurant.id);if(!table)return fail(res,404,'Mesa não encontrada');db.prepare('INSERT INTO table_qr_overrides(table_id,show_menu,show_prices,show_items,show_total,allow_orders,allow_calls,updated_by) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(table_id) DO UPDATE SET show_menu=excluded.show_menu,show_prices=excluded.show_prices,show_items=excluded.show_items,show_total=excluded.show_total,allow_orders=excluded.allow_orders,allow_calls=excluded.allow_calls,updated_by=excluded.updated_by,updated_at=CURRENT_TIMESTAMP').run(table.id,...values,user.id);return send(res,200,{ok:true});}
            const current=db.prepare('SELECT qr_mode FROM restaurant_qr_settings WHERE restaurant_id=?').get(restaurant.id)?.qr_mode||'table',mode=input.qrMode??current;
            if(!['table','cards'].includes(mode))return fail(res,400,'Modo de QR inválido');if(mode!==current&&db.prepare("SELECT 1 FROM tabs WHERE restaurant_id=? AND status='open' LIMIT 1").get(restaurant.id))return fail(res,409,'Finalize as comandas abertas antes de trocar o modo');
            db.prepare('INSERT INTO restaurant_qr_settings(restaurant_id,show_menu,show_prices,show_items,show_total,allow_orders,allow_calls,qr_mode) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(restaurant_id) DO UPDATE SET show_menu=excluded.show_menu,show_prices=excluded.show_prices,show_items=excluded.show_items,show_total=excluded.show_total,allow_orders=excluded.allow_orders,allow_calls=excluded.allow_calls,qr_mode=excluded.qr_mode').run(restaurant.id,...values,mode);return send(res,200,{ok:true,qrMode:mode});
          }
          if(req.method==='POST'&&sub==='/products') {
            if(!can(user,'manageProducts'))return fail(res,403,'Somente gerente');const input=await body(req),name=String(input.name??'').trim(),price=Number(input.priceCents);
            if(!name||!Number.isInteger(price)||price<0||price>100000000||!['menu','festival'].includes(input.kind))return fail(res,400,'Confira nome, tipo e preço');
            const options=Array.isArray(input.options)?input.options:[];if(options.some(x=>!String(x.name??'').trim()||!Array.isArray(x.choices)))return fail(res,400,'Opções inválidas');const categoryId=Number(input.categoryId)||null;if(categoryId&&!db.prepare('SELECT 1 FROM categories WHERE id=? AND restaurant_id=?').get(categoryId,restaurant.id))return fail(res,400,'Categoria inválida');
            const result=db.prepare(`INSERT INTO products(restaurant_id,category_id,name,description,kind,price_cents,options_json,festival_eligible,sells_extra,available)
              VALUES (?,?,?,?,?,?,?,?,?,?)`).run(restaurant.id,categoryId,name,String(input.description??'').slice(0,240),input.kind,price,JSON.stringify(options),input.festivalEligible?1:0,input.sellsExtra===false?0:1,input.available===false?0:1);
            return send(res,201,{id:Number(result.lastInsertRowid)});
          }
          if(req.method==='PATCH'&&(m=sub.match(/^\/products\/(\d+)$/))) {
            if(!hasAdminAccess(user))return fail(res,403,'Sem permissão de gestão');const input=await body(req),productId=Number(m[1]),name=String(input.name??'').trim(),price=Number(input.priceCents),categoryId=Number(input.categoryId)||null;
            const product=db.prepare('SELECT id FROM products WHERE id=? AND restaurant_id=?').get(productId,restaurant.id);if(!product)return fail(res,404,'Produto não encontrado');
            if(!name||!Number.isInteger(price)||price<0||price>100000000||!['menu','festival'].includes(input.kind))return fail(res,400,'Confira nome, tipo e preço');
            const options=Array.isArray(input.options)?input.options:[];if(options.some(option=>!String(option.name??'').trim()||!Array.isArray(option.choices)))return fail(res,400,'Opções inválidas');if(categoryId&&!db.prepare('SELECT 1 FROM categories WHERE id=? AND restaurant_id=?').get(categoryId,restaurant.id))return fail(res,400,'Categoria inválida');
            db.prepare('UPDATE products SET category_id=?,name=?,description=?,kind=?,price_cents=?,options_json=?,festival_eligible=?,sells_extra=?,available=? WHERE id=? AND restaurant_id=?').run(categoryId,name,String(input.description??'').slice(0,240),input.kind,price,JSON.stringify(options),input.festivalEligible?1:0,input.sellsExtra===false?0:1,input.available===false?0:1,productId,restaurant.id);return send(res,200,{ok:true});
          }
          if(req.method==='POST'&&(m=sub.match(/^\/products\/(\d+)\/image$/))) {
            if(!hasAdminAccess(user))return fail(res,403,'Sem permissão de gestão');
            const productId=Number(m[1]),product=db.prepare('SELECT id FROM products WHERE id=? AND restaurant_id=?').get(productId,restaurant.id);
            if(!product)return fail(res,404,'Produto não encontrado');
            const image=await uploadedProductImage(req),relative=`uploads/${restaurant.id}/products/${productId}.webp`,file=resolve(uploadRoot,String(restaurant.id),'products',`${productId}.webp`);
            await mkdir(dirname(file),{recursive:true});await writeFile(file,image);
            db.prepare('UPDATE products SET image_path=? WHERE id=? AND restaurant_id=?').run(relative,productId,restaurant.id);
            return send(res,200,{imageUrl:`/api/public/${restaurant.slug}/products/${productId}/image`});
          }
          if(req.method==='POST'&&sub==='/promotions') {
            if(!can(user,'managePromotions'))return fail(res,403,'Somente gerente');const input=await body(req),name=String(input.name??'').trim(),products=Array.isArray(input.productIds)?input.productIds.map(Number):[];
            if(!name||!['discount','festival_benefit'].includes(input.kind)||!products.length)return fail(res,400,'Nome, tipo e produtos são obrigatórios');
            const dateError=promotionDateError(input);if(dateError)return fail(res,400,dateError);
            const benefit=Number(input.benefitPerGuest??0);if(input.kind==='festival_benefit'&&(!Number.isInteger(benefit)||benefit<1||benefit>50))return fail(res,400,'Quantidade por participante inválida');
            if(products.some(productId=>!db.prepare("SELECT id FROM products WHERE id=? AND restaurant_id=? AND kind='menu' AND (?='discount' OR festival_eligible=1)").get(productId,restaurant.id,input.kind)))return fail(res,400,input.kind==='festival_benefit'?'Selecione apenas produtos elegíveis para benefício de festival':'Selecione produtos à la carte');
            for(const id of products){const product=db.prepare('SELECT id,name,price_cents FROM products WHERE id=? AND restaurant_id=?').get(id,restaurant.id);promotionProductPrice(input,input.kind,id,product);}
            const result=db.prepare(`INSERT INTO promotions(restaurant_id,name,kind,days_json,start_time,end_time,starts_on,ends_on,benefit_per_guest,active)
              VALUES (?,?,?,?,?,?,?,?,?,?)`).run(restaurant.id,name,input.kind,JSON.stringify(Array.isArray(input.days)?input.days:[]),input.startTime??'00:00',input.endTime??'23:59',input.startsOn,input.endsOn||null,benefit,input.active===false?0:1);
            const add=db.prepare('INSERT INTO promotion_products(promotion_id,product_id,discount_price_cents) VALUES (?,?,?)');for(const id of products) {
              const p=db.prepare('SELECT id,name,price_cents FROM products WHERE id=? AND restaurant_id=?').get(id,restaurant.id);if(!p)throw Object.assign(new Error('Produto inválido'),{status:400});add.run(Number(result.lastInsertRowid),id,promotionProductPrice(input,input.kind,id,p)); }
            const recalculatedItems=applyActivePromotionsToOpenTabs(restaurant.id,user.id,Number(result.lastInsertRowid));
            return send(res,201,{id:Number(result.lastInsertRowid),recalculatedItems});
          }
          if(req.method==='PATCH'&&(m=sub.match(/^\/promotions\/(\d+)\/toggle$/))) {
            if(!hasAdminAccess(user))return fail(res,403,'Sem permissão de gestão');const id=Number(m[1]),result=db.prepare('UPDATE promotions SET active=1-active WHERE id=? AND restaurant_id=?').run(id,restaurant.id);if(!result.changes)return fail(res,404,'Promoção não encontrada');
            const isActive=Boolean(db.prepare('SELECT active FROM promotions WHERE id=?').get(id)?.active),recalculatedItems=isActive?applyActivePromotionsToOpenTabs(restaurant.id,user.id,id):0;
            return send(res,200,{ok:true,recalculatedItems});
          }
          if(req.method==='PATCH'&&(m=sub.match(/^\/promotions\/(\d+)$/))) {
            if(!hasAdminAccess(user))return fail(res,403,'Sem permissão de gestão');const input=await body(req),id=Number(m[1]),products=Array.isArray(input.productIds)?input.productIds.map(Number):[];
            const existing=db.prepare('SELECT id FROM promotions WHERE id=? AND restaurant_id=?').get(id,restaurant.id);if(!existing)return fail(res,404,'Promoção não encontrada');
            const name=String(input.name??'').trim();if(!name||!['discount','festival_benefit'].includes(input.kind)||!products.length)return fail(res,400,'Nome, tipo e produtos são obrigatórios');
            const dateError=promotionDateError(input);if(dateError)return fail(res,400,dateError);
            const benefit=Number(input.benefitPerGuest??0);if(input.kind==='festival_benefit'&&(!Number.isInteger(benefit)||benefit<1||benefit>50))return fail(res,400,'Quantidade por participante inválida');
            if(products.some(productId=>!db.prepare("SELECT id FROM products WHERE id=? AND restaurant_id=? AND kind='menu' AND (?='discount' OR festival_eligible=1)").get(productId,restaurant.id,input.kind)))return fail(res,400,input.kind==='festival_benefit'?'Selecione apenas produtos elegíveis para benefício de festival':'Selecione produtos à la carte');
            for(const productId of products){const product=db.prepare('SELECT id,name,price_cents FROM products WHERE id=? AND restaurant_id=?').get(productId,restaurant.id);promotionProductPrice(input,input.kind,productId,product);}
            db.prepare(`UPDATE promotions SET name=?,kind=?,days_json=?,start_time=?,end_time=?,starts_on=?,ends_on=?,benefit_per_guest=?,active=?
              WHERE id=? AND restaurant_id=?`).run(name,input.kind,JSON.stringify(Array.isArray(input.days)?input.days:[]),input.startTime??'00:00',input.endTime??'23:59',input.startsOn||null,input.endsOn||null,benefit,input.active===false?0:1,id,restaurant.id);
            db.prepare('DELETE FROM promotion_products WHERE promotion_id=?').run(id);const add=db.prepare('INSERT INTO promotion_products(promotion_id,product_id,discount_price_cents) VALUES (?,?,?)');
            for(const productId of products){const product=db.prepare('SELECT id,name,price_cents FROM products WHERE id=? AND restaurant_id=?').get(productId,restaurant.id);if(!product)return fail(res,400,'Produto inválido');add.run(id,productId,promotionProductPrice(input,input.kind,productId,product));}
            const recalculatedItems=applyActivePromotionsToOpenTabs(restaurant.id,user.id,id);
            return send(res,200,{ok:true,recalculatedItems});
          }
          if(req.method==='PATCH'&&sub==='/brand') {
            if(!can(user,'manageSettings'))return fail(res,403,'Somente gerente');const input=await body(req),name=String(input.name??'').trim(),color=String(input.primaryColor??'#c59b55');
            const logo=String(input.logoUrl??'').trim();if(!name||!/^#[\da-fA-F]{6}$/.test(color)||logo&&!/^https?:\/\//i.test(logo))return fail(res,400,'Nome, cor ou URL de logo inválidos');db.prepare('UPDATE restaurants SET name=?,logo_url=?,primary_color=? WHERE id=?').run(name,logo.slice(0,500),color,restaurant.id);return send(res,200,{ok:true});
          }
          if(req.method==='POST'&&sub==='/tables') {
            if(!can(user,'manageTables'))return fail(res,403,'Somente gerente');const input=await body(req),number=Number(input.number);if(!Number.isInteger(number)||number<1||number>999)return fail(res,400,'Número inválido');
            try { const r=db.prepare('INSERT INTO dining_tables(restaurant_id,number,table_token,area) VALUES (?,?,?,?)').run(restaurant.id,number,randomBytes(32).toString('base64url'),String(input.area??'Salão').slice(0,60));return send(res,201,{id:Number(r.lastInsertRowid)}); } catch { return fail(res,409,'Número de mesa já cadastrado'); }
          }
          return fail(res,404,'Rota não encontrada');
        }
      }
      return fail(res,404,'Rota não encontrada');
    }
    if(req.method==='GET') {
      const appRoute=/^\/r\/[^/]+\/(?:mesa\/[^/]+|mesa-fixa\/[^/]+|cartao\/[^/]+|equipe|gestao)$/.test(path);
      const requested=decodeURIComponent(path==='/'||appRoute?'/index.html':path),file=resolve(root,'.'+requested);
      if(!file.startsWith(root+sep)&&file!==root) return fail(res,403,'Acesso negado');
      try { const data=await readFile(file);res.writeHead(200,{'content-type':mime[extname(file)]??'application/octet-stream','cache-control':'no-cache','referrer-policy':'no-referrer'});return res.end(data); }
      catch { return fail(res,404,'Arquivo não encontrado'); }
    }
    return fail(res,405,'Método não permitido');
  } catch(error) { console.error(error);return fail(res,error.status??500,error.status?error.message:'Erro interno'); }
});
server.listen(port,host,()=>console.log(`MesaFlow disponível em http://${host}:${port}`));
process.on('SIGINT',()=>{for(const streams of callStreams.values())for(const stream of streams)stream.res.end();server.close(()=>{db.close();process.exit(0);});});
