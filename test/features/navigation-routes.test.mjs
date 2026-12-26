import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:net';

test('legacy restaurant/tab query redirects to a directly accessible encoded customer route',async t=>{
  const directory=await mkdtemp(join(tmpdir(),'mesaflow-navigation-'));
  const portProbe=createServer();
  portProbe.listen(0,'127.0.0.1');
  await new Promise(resolve=>portProbe.once('listening',resolve));
  const port=portProbe.address().port;
  await new Promise(resolve=>portProbe.close(resolve));
  const child=spawn(process.execPath,['src/server.mjs'],{cwd:new URL('../..',import.meta.url),env:{...process.env,PORT:String(port),HOST:'127.0.0.1',MESAFLOW_DB:join(directory,'test.sqlite')},stdio:'ignore'});
  t.after(async()=>{
    child.kill('SIGINT');
    await new Promise(resolve=>child.once('exit',resolve));
    await rm(directory,{recursive:true,force:true});
  });
  const origin=`http://127.0.0.1:${port}`;
  let ready=false;
  for(let attempt=0;attempt<100&&!ready;attempt++){
    try{ready=(await fetch(`${origin}/api/health`)).ok;}catch{}
    if(!ready)await new Promise(resolve=>setTimeout(resolve,50));
  }
  assert.equal(ready,true,'server should become available');

  const legacy=await fetch(`${origin}/?restaurant=koi-sushi&tab=token%2Fplus%2Bvalue`,{redirect:'manual'});
  assert.equal(legacy.status,302);
  assert.equal(legacy.headers.get('location'),'/r/koi-sushi/mesa/token%2Fplus%2Bvalue');
  const direct=await fetch(`${origin}${legacy.headers.get('location')}`);
  assert.equal(direct.status,200);
  assert.match(await direct.text(),/id="root"/);

  const directRoutes=[
    '/r/koi%20sushi',
    '/r/koi%20sushi/mesa-fixa/table%2Ftoken',
    '/r/koi%20sushi/cartao/card%2Btoken',
    '/r/koi%20sushi/mesa/tab%2Ftoken',
    '/r/koi%20sushi/equipe',
    '/r/koi%20sushi/gestao',
    '/r/koi%20sushi/equipe?invite=invite%2Btoken%2Fpart'
  ];
  for(const path of directRoutes){
    const response=await fetch(`${origin}${path}`);
    assert.equal(response.status,200,`${path} should load the client entry point`);
    assert.match(await response.text(),/id="root"/,`${path} should return the React shell`);
  }
});
