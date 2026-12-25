import test from 'node:test';
import assert from 'node:assert/strict';
import {esc,fmtDate,fmtDateTime,money} from '../../public/shared/formatting.js';

test('shared formatting escapes markup and formats Brazilian currency and timestamps',()=>{
  assert.equal(esc('<mesa flow>'), '&lt;mesa flow&gt;');
  assert.equal(money(12345), 'R$ 123,45');
  assert.match(fmtDate('2026-12-25 12:34:00'), /^\d{2}:\d{2}$/);
  assert.notEqual(fmtDateTime('2026-12-25 12:34:00'), '—');
  assert.equal(fmtDateTime(null), '—');
});
