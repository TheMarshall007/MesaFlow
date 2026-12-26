import { mkdtemp, rm, readFile, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { proxyApiRequest } from './legacy-api-proxy.mjs';

const projectRoot = resolve(fileURLToPath(new URL('../../', import.meta.url)));
const publicRoot = resolve(process.env.MESAFLOW_LEGACY_PUBLIC || resolve(projectRoot, 'public'));
const databaseDir = await mkdtemp(resolve(tmpdir(), 'mesaflow-parity-'));
const databaseFile = resolve(databaseDir, 'demo.sqlite');
const backendOrigin = new URL('http://127.0.0.1:4173');
const mime = { '.html':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.svg':'image/svg+xml', '.jpg':'image/jpeg', '.webp':'image/webp', '.png':'image/png', '.txt':'text/plain; charset=utf-8' };

const legacy = createServer(async (request, response) => {
  if (request.url?.startsWith('/api/')) {
    proxyApiRequest(request, response, backendOrigin);
    return;
  }
  try {
    const pathname = decodeURIComponent(new URL(request.url, 'http://127.0.0.1').pathname);
    const relative = pathname === '/' || pathname.startsWith('/r/') ? 'index.html' : pathname.replace(/^\/+/, '');
    const file = resolve(publicRoot, relative);
    if (file !== publicRoot && !file.startsWith(publicRoot + sep)) throw new Error('invalid path');
    const info = await stat(file);
    if (!info.isFile()) throw new Error('not a file');
    response.writeHead(200, { 'content-type': mime[extname(file)] || 'application/octet-stream', 'cache-control':'no-store' });
    response.end(await readFile(file));
  } catch {
    response.writeHead(404, { 'content-type':'text/plain; charset=utf-8' });
    response.end('Arquivo não encontrado');
  }
});

const backend = spawn(process.execPath, ['src/server.mjs'], {
  cwd: projectRoot,
  env: { ...process.env, MESAFLOW_DB: databaseFile, HOST:'127.0.0.1', PORT:'4173', PUBLIC_BASE_URL:'http://127.0.0.1:4174' },
  stdio: 'inherit'
});
let closing = false;
async function close() {
  if (closing) return;
  closing = true;
  await new Promise(resolveClose => legacy.close(resolveClose));
  if (backend.exitCode === null && backend.signalCode === null) {
    const exited = new Promise(resolveExit => backend.once('exit', resolveExit));
    backend.kill();
    await exited;
  }
  await rm(databaseDir, { recursive:true, force:true, maxRetries:10, retryDelay:100 });
}
backend.once('exit', code => {
  if (!closing && code !== 0) {
    console.error(`Backend de demonstração encerrou com código ${code}.`);
    void close();
  }
});
process.once('SIGINT', () => { void close().then(() => process.exit(0)); });
process.once('SIGTERM', () => { void close().then(() => process.exit(0)); });

legacy.listen(4174, '127.0.0.1', () => {
  console.log(`Legado public/: http://127.0.0.1:4174`);
  console.log(`API e banco demo isolado: http://127.0.0.1:4173 (${databaseFile})`);
  console.log('Em outro terminal, rode npm.cmd run dev:react para abrir React em http://127.0.0.1:5173.');
  console.log('Encerre com Ctrl+C; o banco temporário será removido.');
});
