import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {defaultOrderTiming,orderTimingLevel} from '../../public/features/orders/timing.js';
import {readOrderTiming,saveOrderTiming,validateOrderTiming} from '../../src/features/orders/order-timing-settings.mjs';

test('limites mudam no instante correto por etapa',()=>{
  const settings=defaultOrderTiming();
  for(const [stage,{warningMinutes,lateMinutes}] of Object.entries(settings.stages)){
    assert.equal(orderTimingLevel(warningMinutes*60000-1,stage,settings),'normal');
    assert.equal(orderTimingLevel(warningMinutes*60000,stage,settings),'warning');
    assert.equal(orderTimingLevel(lateMinutes*60000,stage,settings),'late');
  }
  assert.equal(orderTimingLevel(null,'new',settings),'unknown');
});

test('configuração valida limites e permanece isolada por restaurante',()=>{
  const db=new DatabaseSync(':memory:');
  try{
    db.exec('CREATE TABLE order_timing_settings(restaurant_id INTEGER PRIMARY KEY,settings_json TEXT NOT NULL,updated_by INTEGER,updated_at TEXT DEFAULT CURRENT_TIMESTAMP)');
    const settings=defaultOrderTiming();settings.showElapsed=false;settings.stages.new={warningMinutes:4,lateMinutes:8};
    assert.deepEqual(validateOrderTiming(settings),settings);
    assert.equal(validateOrderTiming({...settings,stages:{...settings.stages,new:{warningMinutes:8,lateMinutes:8}}}),null);
    assert.equal(validateOrderTiming({...settings,stages:{...settings.stages,new:{warningMinutes:-1,lateMinutes:8}}}),null);
    assert.equal(validateOrderTiming({...settings,showElapsed:'false'}),null);
    saveOrderTiming(db,1,10,settings);
    assert.deepEqual(readOrderTiming(db,1),settings);
    assert.deepEqual(readOrderTiming(db,2),defaultOrderTiming());
  }finally{db.close();}
});
