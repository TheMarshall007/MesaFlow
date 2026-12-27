import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:net';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';

async function withFreshRestaurant(t,run){
  const directory=await mkdtemp(join(tmpdir(),'mesaflow-staff-'));
  const probe=createServer();probe.listen(0,'127.0.0.1');await new Promise(resolve=>probe.once('listening',resolve));
  const port=probe.address().port;await new Promise(resolve=>probe.close(resolve));
  const child=spawn(process.execPath,['src/server.mjs'],{cwd:new URL('../..',import.meta.url),env:{...process.env,PORT:String(port),HOST:'127.0.0.1',MESAFLOW_DB:join(directory,'fresh.sqlite')},stdio:'ignore'});
  const origin=`http://127.0.0.1:${port}`;
  t.after(async()=>{child.kill('SIGINT');await new Promise(resolve=>child.once('exit',resolve));await rm(directory,{recursive:true,force:true});});
  let ready=false;for(let attempt=0;attempt<160&&!ready;attempt++){try{ready=(await fetch(`${origin}/api/health`)).ok;}catch{}if(!ready)await new Promise(resolve=>setTimeout(resolve,50));}
  assert.equal(ready,true,'fresh database server should become available');
  const request=async(path,{cookie,method='GET',body}={})=>fetch(`${origin}${path}`,{method,headers:{...(cookie?{cookie}:{}),...(body?{'content-type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,redirect:'manual'});
  const api='/api/restaurants/koi-sushi';
  const login=async(username,pin,cookie)=>request(`${api}/login`,{method:'POST',cookie,body:{username,pin,password:pin}});
  await run({api,origin,request,login,dbPath:join(directory,'fresh.sqlite')});
}

const cookiePair=response=>response.headers.getSetCookie().map(value=>value.split(';',1)[0]).join('; ');
const json=async response=>response.json();

for(const profile of [
  {username:'gerente',role:'manager'},
  {username:'garcom',role:'server'},
  {username:'cozinha',role:'kitchen'}
])test(`sessão React e permissões de ${profile.role} usam banco novo e dispositivo vinculado`,async t=>withFreshRestaurant(t,async({api,request,login,dbPath})=>{
  const denied=await login(profile.username,'0000');assert.equal(denied.status,profile.role==='manager'?401:403);
  const managerResponse=await login('gerente','1234');assert.equal(managerResponse.status,200);
  const managerCookie=cookiePair(managerResponse);
  const inviteResponse=await request(`${api}/staff/users/${profile.username==='gerente'?1:profile.username==='garcom'?2:3}/invite`,{method:'POST',cookie:managerCookie});
  assert.equal(inviteResponse.status,201);
  const activationUrl=(await json(inviteResponse)).activationUrl,token=new URL(activationUrl).searchParams.get('invite');
  assert.equal((await request(`${api}/invite/inspect?token=${encodeURIComponent(token)}`)).status,200);
  const accept=await request(`${api}/invite/accept`,{method:'POST',body:{token,password:'senha-de-teste-segura'}});assert.equal(accept.status,200);
  const boundCookie=cookiePair(accept);
  assert.equal((await login(profile.username,'senha-de-teste-segura',boundCookie)).status,200);
  assert.equal((await login(profile.username,'senha-de-teste-segura')).status,profile.role==='manager'?200:403,'manager may access a new browser; other profiles require an invite');
  const stateResponse=await request(`${api}/staff/state`,{cookie:boundCookie});assert.equal(stateResponse.status,200);
  const state=await json(stateResponse);assert.equal(state.currentUser.role,profile.role);
  const permissions=state.currentUser.permissions;
  if(profile.role==='manager')assert.equal(permissions.manageTeam,true);
  for(const key of ['viewOpenTabs','kitchenQueue','manageCalls'])assert.equal(Boolean(permissions[key]),profile.role==='manager'||(profile.role==='server'&&key!=='kitchenQueue')||(profile.role==='kitchen'&&key==='kitchenQueue'));
  if(profile.role==='kitchen'){assert.equal(state.tables.length,0);assert.equal(state.calls.length,0);assert.equal(state.kitchenGrouping!==null,true);}
  if(profile.role==='server'){assert.ok(state.tables.length);assert.equal(state.kitchenGrouping,null);}
  if(profile.role==='manager'){assert.ok(state.tables.length);assert.ok(state.staff.length);}
  const profileRole=(await request(`${api}/staff/state`,{cookie:boundCookie})).status;assert.equal(profileRole,200);
  const expiredToken=`expired-${profile.username}-invite`;
  const database=new DatabaseSync(dbPath);
  const restaurant=database.prepare("SELECT id FROM restaurants WHERE slug='koi-sushi'").get();
  const target=database.prepare('SELECT id FROM users WHERE restaurant_id=? AND username=?').get(restaurant.id,profile.username);
  const issuer=database.prepare('SELECT id FROM users WHERE restaurant_id=? AND username=?').get(restaurant.id,'gerente');
  database.prepare('INSERT INTO staff_invites(token_hash,restaurant_id,user_id,issued_by,purpose,created_at,expires_at) VALUES (?,?,?,?,?,?,?)')
    .run(createHash('sha256').update(expiredToken).digest('hex'),restaurant.id,target.id,issuer.id,'activate',Date.now()-1000,Date.now()-1);
  database.close();
  const expired=await request(`${api}/invite/inspect?token=${expiredToken}`);assert.equal(expired.status,410);
  if(profile.role==='kitchen'){
    assert.equal((await request(`${api}/staff/orders`,{method:'POST',cookie:boundCookie,body:{tabId:1,items:[]}})).status,403);
    assert.equal((await request(`${api}/staff/calls/999/claim`,{method:'PATCH',cookie:boundCookie,body:{}})).status,403);
  }
  if(profile.role==='server')assert.equal((await request(`${api}/staff/users`,{cookie:boundCookie})).status,403);
  if(profile.role==='manager')assert.equal((await request(`${api}/staff/roles`,{method:'POST',cookie:boundCookie,body:{name:'x',permissions:[]}})).status,400);
}));
