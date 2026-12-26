import test from 'node:test';
import assert from 'node:assert/strict';
import {resolvePortal} from '../../client/src/services/navigation/resolve-portal.js';
import {resolveStaffScreen} from '../../client/src/services/navigation/staff-screen.js';

test('resolve o portal correto a partir das rotas públicas e da equipe',()=>{
  const cases=[
    ['/r/koi-sushi','home','koi-sushi',null],
    ['/r/koi-sushi/mesa/secret-tab','customer','koi-sushi','secret-tab'],
    ['/r/koi-sushi/mesa-fixa/table-token','tableCustomer','koi-sushi','table-token'],
    ['/r/koi-sushi/cartao/card-token','cardCustomer','koi-sushi','card-token'],
    ['/r/koi-sushi/equipe','staff','koi-sushi',null],
    ['/r/koi-sushi/gestao','manager','koi-sushi',null]
  ];
  for(const [pathname,kind,slug,token] of cases){
    assert.deepEqual(resolvePortal({pathname,search:''}),{kind,slug,token});
  }
});

test('decodifica slug/token e mantém o restaurante legado como fallback',()=>{
  assert.deepEqual(resolvePortal({pathname:'/r/koi%20sushi/mesa/token%2B1',search:''}),{
    kind:'customer',slug:'koi sushi',token:'token+1'
  });
  assert.deepEqual(resolvePortal({pathname:'/',search:'?restaurant=demo'}),{
    kind:'home',slug:'demo',token:null
  });
});

test('preserva os links antigos por query e a prioridade das entradas QR',()=>{
  assert.deepEqual(resolvePortal({pathname:'/',search:'?restaurant=demo&tab=KOI%2F101'}),{
    kind:'customer',slug:'demo',token:'KOI/101'
  });
  assert.deepEqual(resolvePortal({pathname:'/r/path-shop/gestao',search:'?restaurant=query-shop&tab=query-token'}),{
    kind:'customer',slug:'path-shop',token:'query-token'
  });
  assert.deepEqual(resolvePortal({pathname:'/r/path-shop/mesa-fixa/table%2Ftoken',search:'?tab=query-token'}),{
    kind:'tableCustomer',slug:'path-shop',token:'table/token'
  });
  assert.deepEqual(resolvePortal({pathname:'/r/path-shop/cartao/card%2Btoken',search:'?tab=query-token'}),{
    kind:'cardCustomer',slug:'path-shop',token:'card+token'
  });
});

test('prioriza convite em acesso direto e preserva o slug da rota',()=>{
  assert.deepEqual(resolvePortal({pathname:'/r/meu-restaurante/equipe',search:'?invite=token%2Bcom%2Freserva'}),{
    kind:'invite',slug:'meu-restaurante',token:'token+com/reserva'
  });
  assert.deepEqual(resolvePortal({pathname:'/',search:'?restaurant=demo&invite=legacy%3Dtoken'}),{
    kind:'invite',slug:'demo',token:'legacy=token'
  });
});

test('mantém fallback e permissões de entrada da equipe',()=>{
  assert.equal(resolveStaffScreen('staff',{}),'staff');
  assert.equal(resolveStaffScreen('staff',{viewOrders:true}),'staff');
  assert.equal(resolveStaffScreen('staff',{kitchenQueue:true}),'kitchen');
  assert.equal(resolveStaffScreen('manager',{manageSettings:true}),'denied');
  assert.equal(resolveStaffScreen('manager',{manageTeam:true}),'staff');
});
