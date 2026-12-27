export function createMenuStaffRoutes(dependencies) {
  const {db,body,send:sendJson,fail:failJson,hasAdminAccess,can,uploadedProductImage,uploadRoot,resolve,dirname,mkdir,writeFile,applyActivePromotionsToOpenTabs,promotionDateError,promotionProductPrice,updateProductPreparation,publishOrderChange}=dependencies;
  return async function menuStaffRoutes(req,res,{sub,restaurant,user}) {
    const send=(...args)=>{sendJson(...args);return true;};
    const fail=(...args)=>{failJson(...args);return true;};
    let m;
          if(req.method==='POST'&&sub==='/products') {
            if(!can(user,'manageProducts'))return fail(res,403,'Somente gerente');const input=await body(req),name=String(input.name??'').trim(),price=Number(input.priceCents);
            if(!name||!Number.isInteger(price)||price<0||price>100000000||!['menu','festival'].includes(input.kind))return fail(res,400,'Confira nome, tipo e preço');
            const options=Array.isArray(input.options)?input.options:[];if(options.some(x=>!String(x.name??'').trim()||!Array.isArray(x.choices)))return fail(res,400,'Opções inválidas');const categoryId=Number(input.categoryId)||null;if(categoryId&&!db.prepare('SELECT 1 FROM categories WHERE id=? AND restaurant_id=?').get(categoryId,restaurant.id))return fail(res,400,'Categoria inválida');
            if(input.requiresPrep!==undefined&&typeof input.requiresPrep!=='boolean')return fail(res,400,'Configuração de preparo inválida');
            const result=db.prepare(`INSERT INTO products(restaurant_id,category_id,name,description,kind,price_cents,options_json,festival_eligible,sells_extra,available)
              VALUES (?,?,?,?,?,?,?,?,?,?)`).run(restaurant.id,categoryId,name,String(input.description??'').slice(0,240),input.kind,price,JSON.stringify(options),input.festivalEligible?1:0,input.sellsExtra===false?0:1,input.available===false?0:1);
            const id=Number(result.lastInsertRowid);db.prepare('UPDATE products SET requires_prep=? WHERE id=?').run(Number(input.requiresPrep??input.kind!=='festival'),id);
            return send(res,201,{id});
          }
          if(req.method==='PATCH'&&(m=sub.match(/^\/products\/(\d+)$/))) {
            if(!can(user,'manageProducts'))return fail(res,403,'Sem permissão de gestão');const input=await body(req),productId=Number(m[1]),name=String(input.name??'').trim(),price=Number(input.priceCents),categoryId=Number(input.categoryId)||null;
            const product=db.prepare('SELECT id FROM products WHERE id=? AND restaurant_id=?').get(productId,restaurant.id);if(!product)return fail(res,404,'Produto não encontrado');
            if(!name||!Number.isInteger(price)||price<0||price>100000000||!['menu','festival'].includes(input.kind))return fail(res,400,'Confira nome, tipo e preço');
            const options=Array.isArray(input.options)?input.options:[];if(options.some(option=>!String(option.name??'').trim()||!Array.isArray(option.choices)))return fail(res,400,'Opções inválidas');if(categoryId&&!db.prepare('SELECT 1 FROM categories WHERE id=? AND restaurant_id=?').get(categoryId,restaurant.id))return fail(res,400,'Categoria inválida');
            if(input.requiresPrep!==undefined&&typeof input.requiresPrep!=='boolean')return fail(res,400,'Configuração de preparo inválida');
            db.prepare('UPDATE products SET category_id=?,name=?,description=?,kind=?,price_cents=?,options_json=?,festival_eligible=?,sells_extra=?,available=? WHERE id=? AND restaurant_id=?').run(categoryId,name,String(input.description??'').slice(0,240),input.kind,price,JSON.stringify(options),input.festivalEligible?1:0,input.sellsExtra===false?0:1,input.available===false?0:1,productId,restaurant.id);
            if(input.requiresPrep!==undefined){const tabs=updateProductPreparation(db,{restaurantId:restaurant.id,productId,requiresPrep:input.requiresPrep,actorId:user.id})||[];for(const tabId of tabs)publishOrderChange(restaurant.id,tabId);}
            return send(res,200,{ok:true});
          }
          if(req.method==='POST'&&(m=sub.match(/^\/products\/(\d+)\/image$/))) {
            if(!can(user,'manageProducts'))return fail(res,403,'Sem permissão de gestão');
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
            if(!can(user,'managePromotions'))return fail(res,403,'Sem permissão de gestão');const id=Number(m[1]),result=db.prepare('UPDATE promotions SET active=1-active WHERE id=? AND restaurant_id=?').run(id,restaurant.id);if(!result.changes)return fail(res,404,'Promoção não encontrada');
            const isActive=Boolean(db.prepare('SELECT active FROM promotions WHERE id=?').get(id)?.active),recalculatedItems=isActive?applyActivePromotionsToOpenTabs(restaurant.id,user.id,id):0;
            return send(res,200,{ok:true,recalculatedItems});
          }
          if(req.method==='PATCH'&&(m=sub.match(/^\/promotions\/(\d+)$/))) {
            if(!can(user,'managePromotions'))return fail(res,403,'Sem permissão de gestão');const input=await body(req),id=Number(m[1]),products=Array.isArray(input.productIds)?input.productIds.map(Number):[];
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
    return false;
  };
}
