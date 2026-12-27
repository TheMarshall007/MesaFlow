import {defaultOrderTiming,orderTimingStages} from '../../../public/features/orders/timing.js';

export function readOrderTiming(db,restaurantId){
  const row=db.prepare('SELECT settings_json FROM order_timing_settings WHERE restaurant_id=?').get(restaurantId);
  return row?JSON.parse(row.settings_json):defaultOrderTiming();
}
export function validateOrderTiming(input){
  if(typeof input?.showElapsed!=='boolean'||!input.stages)return null;
  const stages={};
  for(const stage of orderTimingStages){
    const {warningMinutes,lateMinutes}=input.stages[stage]||{};
    if(!Number.isInteger(warningMinutes)||!Number.isInteger(lateMinutes)||warningMinutes<1||lateMinutes<=warningMinutes||lateMinutes>10080)return null;
    stages[stage]={warningMinutes,lateMinutes};
  }
  return {showElapsed:input.showElapsed,stages};
}
export function saveOrderTiming(db,restaurantId,userId,settings){
  db.prepare(`INSERT INTO order_timing_settings(restaurant_id,settings_json,updated_by) VALUES (?,?,?)
    ON CONFLICT(restaurant_id) DO UPDATE SET settings_json=excluded.settings_json,updated_by=excluded.updated_by,updated_at=CURRENT_TIMESTAMP`)
    .run(restaurantId,JSON.stringify(settings),userId);
}
