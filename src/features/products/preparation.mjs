// O estado automático distingue cobranças sem preparo de entregas confirmadas.
export function reconcileOrderPreparation(db,orderId,{added=false,actorId=null}={}){
  const order=db.prepare("SELECT o.*,t.status AS tab_status FROM orders o JOIN tabs t ON t.id=o.tab_id WHERE o.id=?").get(orderId);
  if(!order||!['new','preparing','ready'].includes(order.status)&&!(order.tab_status==='open'&&order.status==='served'&&order.auto_no_prep))return;
  const count=db.prepare("SELECT COUNT(*) AS n FROM order_items WHERE order_id=? AND requires_prep=1").get(orderId).n;
  let next=null,automatic=0;
  if(!count&&order.status!=='served'){next='served';automatic=1;}
  else if(count&&(order.auto_no_prep||added&&order.status==='ready'))next='new';
  if(!next)return;
  db.prepare("UPDATE orders SET status=?,auto_no_prep=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").run(next,automatic,orderId);
  db.prepare("INSERT INTO order_history(restaurant_id,order_id,actor_id,action,details_json) VALUES (?,?,?,?,?)")
    .run(order.restaurant_id,orderId,actorId,'preparation_changed',JSON.stringify({from:order.status,to:next,withoutPreparation:Boolean(automatic)}));
}

export function updateProductPreparation(db,{restaurantId,productId,requiresPrep,actorId}){
  const old=db.prepare('SELECT requires_prep FROM products WHERE id=? AND restaurant_id=?').get(productId,restaurantId);
  if(!old||Boolean(old.requires_prep)===requiresPrep)return;
  db.exec('SAVEPOINT product_preparation');
  try{
    db.prepare('UPDATE products SET requires_prep=? WHERE id=? AND restaurant_id=?').run(Number(requiresPrep),productId,restaurantId);
    const orders=db.prepare("SELECT DISTINCT o.id,o.tab_id FROM orders o JOIN tabs t ON t.id=o.tab_id JOIN order_items i ON i.order_id=o.id WHERE o.restaurant_id=? AND i.product_id=? AND (o.status IN ('new','preparing','ready') OR (t.status='open' AND o.status='served' AND o.auto_no_prep=1))").all(restaurantId,productId);
    for(const order of orders){
      db.prepare('UPDATE order_items SET requires_prep=? WHERE order_id=? AND product_id=?').run(Number(requiresPrep),order.id,productId);
      reconcileOrderPreparation(db,order.id,{added:requiresPrep,actorId});
    }
    db.exec('RELEASE product_preparation');
    return [...new Set(orders.map(order=>order.tab_id))];
  }catch(error){db.exec('ROLLBACK TO product_preparation; RELEASE product_preparation');throw error;}
}
