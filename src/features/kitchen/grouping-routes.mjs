export function createKitchenGroupingRoutes({db,body,send,fail,can,publishKitchenGroupingChange}){
  const handledSend=(...args)=>{send(...args);return true;};
  const handledFail=(...args)=>{fail(...args);return true;};
  return async function handleKitchenGrouping(req,res,{sub,restaurant,user}){
    if(req.method==='PATCH'&&sub==='/kitchen-grouping') {
      if(!can(user,'kitchenQueue')&&!can(user,'manageSettings'))return handledFail(res,403,'Sem permissão para alterar o agrupamento da cozinha');
      const input=await body(req);if(typeof input.enabled!=='boolean')return handledFail(res,400,'Informe se o agrupamento ficará ligado ou desligado');
      db.prepare(`INSERT INTO kitchen_grouping_settings(restaurant_id,enabled,updated_by,updated_at) VALUES (?,?,?,CURRENT_TIMESTAMP)
        ON CONFLICT(restaurant_id) DO UPDATE SET enabled=excluded.enabled,updated_by=excluded.updated_by,updated_at=CURRENT_TIMESTAMP`).run(restaurant.id,Number(input.enabled),user.id);
      publishKitchenGroupingChange(restaurant.id);return handledSend(res,200,{ok:true,enabled:input.enabled});
    }
    const groupingProductMatch=sub.match(/^\/kitchen-grouping\/products\/(\d+)$/);
    if(req.method==='PATCH'&&groupingProductMatch) {
      if(!can(user,'manageSettings'))return handledFail(res,403,'Somente a gerência pode configurar produtos agrupáveis');
      const input=await body(req);if(typeof input.enabled!=='boolean')return handledFail(res,400,'Informe se o produto pode ser agrupado');
      const product=db.prepare("SELECT id FROM products WHERE id=? AND restaurant_id=? AND kind='menu'").get(Number(groupingProductMatch[1]),restaurant.id);if(!product)return handledFail(res,404,'Produto de cardápio não encontrado');
      db.prepare(`INSERT INTO kitchen_grouping_products(restaurant_id,product_id,enabled,updated_by,updated_at) VALUES (?,?,?,?,CURRENT_TIMESTAMP)
        ON CONFLICT(restaurant_id,product_id) DO UPDATE SET enabled=excluded.enabled,updated_by=excluded.updated_by,updated_at=CURRENT_TIMESTAMP`).run(restaurant.id,product.id,Number(input.enabled),user.id);
      publishKitchenGroupingChange(restaurant.id);return handledSend(res,200,{ok:true,productId:product.id,enabled:input.enabled});
    }
    if(req.method==='POST'&&sub==='/kitchen-grouping/recommendations') {
      if(!can(user,'kitchenQueue'))return handledFail(res,403,'Somente a cozinha pode enviar recomendações');
      const input=await body(req),productId=Number(input.productId);if(!Number.isInteger(productId)||typeof input.enabled!=='boolean'||input.reason!=null&&typeof input.reason!=='string')return handledFail(res,400,'Produto ou recomendação inválidos');
      const product=db.prepare("SELECT id FROM products WHERE id=? AND restaurant_id=? AND kind='menu'").get(productId,restaurant.id);if(!product)return handledFail(res,404,'Produto de cardápio não encontrado');
      const current=db.prepare('SELECT enabled FROM kitchen_grouping_products WHERE restaurant_id=? AND product_id=?').get(restaurant.id,product.id);if(Boolean(current?.enabled)===input.enabled)return handledFail(res,409,'O produto já está nessa configuração');
      try {
        const created=db.prepare(`INSERT INTO kitchen_grouping_recommendations(restaurant_id,product_id,requested_enabled,reason,requested_by)
          VALUES (?,?,?,?,?)`).run(restaurant.id,product.id,Number(input.enabled),String(input.reason??'').trim().slice(0,500),user.id);
        publishKitchenGroupingChange(restaurant.id);return handledSend(res,201,{id:Number(created.lastInsertRowid)});
      } catch { return handledFail(res,409,'Já existe uma recomendação pendente para esse produto'); }
    }
    const groupingRecommendationMatch=sub.match(/^\/kitchen-grouping\/recommendations\/(\d+)$/);
    if(req.method==='PATCH'&&groupingRecommendationMatch) {
      if(!can(user,'manageSettings'))return handledFail(res,403,'Somente a gerência pode decidir recomendações');
      const input=await body(req);if(!['approved','rejected'].includes(input.decision))return handledFail(res,400,'Decisão inválida');
      const recommendation=db.prepare("SELECT * FROM kitchen_grouping_recommendations WHERE id=? AND restaurant_id=? AND status='pending'").get(Number(groupingRecommendationMatch[1]),restaurant.id);if(!recommendation)return handledFail(res,404,'Recomendação pendente não encontrada');
      db.exec('BEGIN IMMEDIATE');try {
        if(input.decision==='approved')db.prepare(`INSERT INTO kitchen_grouping_products(restaurant_id,product_id,enabled,updated_by,updated_at) VALUES (?,?,?,?,CURRENT_TIMESTAMP)
          ON CONFLICT(restaurant_id,product_id) DO UPDATE SET enabled=excluded.enabled,updated_by=excluded.updated_by,updated_at=CURRENT_TIMESTAMP`).run(restaurant.id,recommendation.product_id,recommendation.requested_enabled,user.id);
        db.prepare("UPDATE kitchen_grouping_recommendations SET status=?,reviewed_by=?,reviewed_at=CURRENT_TIMESTAMP WHERE id=? AND status='pending'").run(input.decision,user.id,recommendation.id);
        db.exec('COMMIT');
      } catch(error) { db.exec('ROLLBACK');throw error; }
      publishKitchenGroupingChange(restaurant.id);return handledSend(res,200,{ok:true,decision:input.decision});
    }
    return false;
  };
}
