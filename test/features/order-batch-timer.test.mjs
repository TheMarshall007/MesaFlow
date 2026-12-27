import test from 'node:test';
import assert from 'node:assert/strict';
import {formatKitchenHoursMinutes} from '../../public/features/kitchen/timer.js';

test('timer compacto mostra horas e minutos decorridos sem segundos',()=>{
  assert.equal(formatKitchenHoursMinutes(0),'00:00');
  assert.equal(formatKitchenHoursMinutes(7*60000+59000),'00:07');
  assert.equal(formatKitchenHoursMinutes((43*60+27)*60000+57000),'43:27');
  assert.equal(formatKitchenHoursMinutes(null),'—');
  assert.equal(formatKitchenHoursMinutes(-1),'—');
});
