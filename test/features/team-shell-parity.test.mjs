import test from 'node:test';
import assert from 'node:assert/strict';
import {initialStaffView,staffSessionExpired,staffViewsFor} from '../../client/src/services/navigation/staff-access.js';
import {resolveStaffScreen} from '../../client/src/services/navigation/staff-screen.js';

test('mantém a visão geral disponível para perfil sem permissões de seção',()=>{
  assert.deepEqual(staffViewsFor({}).map(([key])=>key),['overview']);
  assert.equal(initialStaffView({}),'overview');
  assert.equal(resolveStaffScreen('staff',{}),'staff');
});

test('exibe somente áreas permitidas e inicia na primeira área útil do perfil',()=>{
  const profiles=[
    [{viewOpenTabs:true,viewOrders:true},['overview','tables','orders'],'overview'],
    [{openTabs:true},['overview','tables'],'tables'],
    [{kitchenQueue:true},['overview','orders'],'orders'],
    [{manageTeam:true,manageSettings:true},['overview','team','settings'],'team']
  ];
  for(const [permissions,expected,initial] of profiles){
    assert.deepEqual(staffViewsFor(permissions).map(([key])=>key),expected);
    assert.equal(initialStaffView(permissions),initial);
  }
});

test('nega gestão sem manageTeam e reconhece sessão expirada por 401',()=>{
  assert.equal(resolveStaffScreen('manager',{manageSettings:true}),'denied');
  assert.equal(resolveStaffScreen('manager',{manageTeam:true}),'staff');
  assert.equal(staffSessionExpired({status:401}),true);
  assert.equal(staffSessionExpired({status:403}),false);
  assert.equal(staffSessionExpired({status:500}),false);
});
