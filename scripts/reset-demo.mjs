import { db, restaurantBySlug, seedDemoScenario } from '../src/db.mjs';

const restaurant=restaurantBySlug('koi-sushi');
if(!restaurant)throw new Error('Restaurante demonstrativo nao encontrado');
const codes=['KOI-D01','KOI-D02','KOI-D03'];
const tabs=db.prepare(`SELECT id FROM tabs WHERE restaurant_id=? AND code IN (${codes.map(()=>'?').join(',')})`).all(restaurant.id,...codes);
const tabIds=tabs.map(tab=>tab.id);
const orders=tabIds.length?db.prepare(`SELECT id FROM orders WHERE restaurant_id=? AND tab_id IN (${tabIds.map(()=>'?').join(',')})`).all(restaurant.id,...tabIds):[];
const orderIds=orders.map(order=>order.id);
db.exec('BEGIN IMMEDIATE');
try {
  if(tabIds.length){db.prepare(`DELETE FROM service_calls WHERE restaurant_id=? AND tab_id IN (${tabIds.map(()=>'?').join(',')})`).run(restaurant.id,...tabIds);}
  if(orderIds.length){db.prepare(`DELETE FROM order_history WHERE restaurant_id=? AND order_id IN (${orderIds.map(()=>'?').join(',')})`).run(restaurant.id,...orderIds);db.prepare(`DELETE FROM order_items WHERE restaurant_id=? AND order_id IN (${orderIds.map(()=>'?').join(',')})`).run(restaurant.id,...orderIds);db.prepare(`DELETE FROM orders WHERE restaurant_id=? AND id IN (${orderIds.map(()=>'?').join(',')})`).run(restaurant.id,...orderIds);}
  if(tabIds.length)db.prepare(`DELETE FROM tabs WHERE restaurant_id=? AND id IN (${tabIds.map(()=>'?').join(',')})`).run(restaurant.id,...tabIds);
  seedDemoScenario(restaurant.id);
  db.exec('COMMIT');
} catch(error) {db.exec('ROLLBACK');throw error;}
console.log('Cenario demonstrativo KOI-D01/02/03 restaurado. Comanda KOI-101 preservada.');
db.close();
