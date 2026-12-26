import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { proxyApiRequest } from '../../docs/migration-parity/legacy-api-proxy.mjs';

test('a comparação local encaminha API do legado para o backend demo, preservando corpo e resposta', async t => {
  const backend = createServer(async (request, response) => {
    let body = '';
    for await (const chunk of request) body += chunk;
    response.writeHead(201, { 'content-type':'application/json' });
    response.end(JSON.stringify({ method:request.method, url:request.url, body }));
  });
  backend.listen(0, '127.0.0.1');
  await once(backend, 'listening');
  t.after(() => backend.close());
  const backendOrigin = new URL(`http://127.0.0.1:${backend.address().port}`);

  const legacy = createServer((request, response) => proxyApiRequest(request, response, backendOrigin));
  legacy.listen(0, '127.0.0.1');
  await once(legacy, 'listening');
  t.after(() => legacy.close());

  const result = await fetch(`http://127.0.0.1:${legacy.address().port}/api/demo/action?source=legacy`, {
    method:'POST', headers:{ 'content-type':'application/json' }, body:JSON.stringify({ value:7 })
  });
  assert.equal(result.status, 201);
  assert.deepEqual(await result.json(), {
    method:'POST', url:'/api/demo/action?source=legacy', body:'{"value":7}'
  });
});
