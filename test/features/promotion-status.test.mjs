import test from 'node:test';
import assert from 'node:assert/strict';
import {promotionDisplayStatus} from '../../src/features/menu/promotion-status.mjs';

test('situação diferencia pausa, vigência futura, encerramento e aplicação atual',()=>{
  const now=new Date('2026-12-27T12:00:00Z'),base={id:1,active:1,starts_on:'2026-12-26',ends_on:null};
  assert.equal(promotionDisplayStatus(base,new Set([1]),now),'live');
  assert.equal(promotionDisplayStatus(base,new Set(),now),'scheduled');
  assert.equal(promotionDisplayStatus({...base,active:0},new Set([1]),now),'paused');
  assert.equal(promotionDisplayStatus({...base,starts_on:'2026-12-28'},new Set(),now),'scheduled');
  assert.equal(promotionDisplayStatus({...base,ends_on:'2026-12-26'},new Set(),now),'ended');
});
