export function createMenuPublicRoutes({db,dataRoot,uploadRoot,restaurantBySlug,activePromotions,send,fail,readFile,resolve,sep}){
  return async function menuPublicRoutes(req,res,path){
    const imageMatch=path.match(/^\/api\/public\/([^/]+)\/products\/(\d+)\/image$/);
    if(imageMatch&&req.method==='GET'){
      const restaurant=restaurantBySlug(imageMatch[1]);
      const product=restaurant&&db.prepare('SELECT image_path FROM products WHERE id=? AND restaurant_id=?').get(Number(imageMatch[2]),restaurant.id);
      if(!product?.image_path.startsWith('uploads/')){fail(res,404,'Imagem n??o encontrada');return true;}
      const file=resolve(dataRoot,product.image_path);
      if(!file.startsWith(uploadRoot+sep)){fail(res,404,'Imagem n??o encontrada');return true;}
      try{const data=await readFile(file);res.writeHead(200,{'content-type':'image/webp','cache-control':'public, max-age=3600','x-content-type-options':'nosniff'});res.end(data);return true;}
      catch{fail(res,404,'Imagem n??o encontrada');return true;}
    }
    const landing=path.match(/^\/api\/public\/([^/]+)\/landing$/);
    if(landing&&req.method==='GET'){
      const restaurant=restaurantBySlug(landing[1]);if(!restaurant){fail(res,404,'Restaurante n??o encontrado');return true;}
      const qrMode=db.prepare('SELECT qr_mode FROM restaurant_qr_settings WHERE restaurant_id=?').get(restaurant.id)?.qr_mode||'table';
      const categories=db.prepare('SELECT id,name,sort_order FROM categories WHERE restaurant_id=? ORDER BY sort_order,id').all(restaurant.id);
      const products=db.prepare('SELECT id,category_id,name,description,price_cents,kind,image_path FROM products WHERE restaurant_id=? AND available=1 ORDER BY category_id,id').all(restaurant.id).map(product=>({...product,imageUrl:product.image_path?.startsWith('uploads/')?`/api/public/${restaurant.slug}/products/${product.id}/image`:product.image_path}));
      send(res,200,{restaurant:{slug:restaurant.slug,name:restaurant.name,logoUrl:restaurant.logo_url,primaryColor:restaurant.primary_color,accentColor:restaurant.accent_color},qrMode,categories,products,promotions:activePromotions(restaurant.id)});return true;
    }
    return false;
  };
}
