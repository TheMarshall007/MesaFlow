import test from 'node:test';
import assert from 'node:assert/strict';
import {resolvePortal} from '../../client/src/services/navigation/resolve-portal.js';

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
