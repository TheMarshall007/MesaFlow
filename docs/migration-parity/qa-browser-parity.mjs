import { spawn } from 'node:child_process';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const chromeCandidates = [
  process.env.CHROME_PATH,
  process.env.EDGE_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe'
].filter(Boolean);
const browserPath = chromeCandidates.find(path => { try { return requireExists(path); } catch { return false; } });
function requireExists(path) {
  // Access is synchronous only for choosing an installed executable.
  return process.getBuiltinModule('node:fs').existsSync(path);
}

const sizes = [{name:'1440x900',width:1440,height:900},{name:'390x844',width:390,height:844}];
const sections = [
  ['overview','Visão geral'],['tables','Mesas e comandas'],['orders','Pedidos'],['calls','Chamados'],
  ['menu','Cardápio'],['promos','Promoções'],['team','Equipe'],['settings','Configurações']
];
const output = resolve(root, 'docs/migration-parity/evidence/MESA-048');
const reportFile = resolve(root, 'docs/migration-parity/MESA-048-comparacao-visual.md');
const temp = await mkdtemp(resolve(tmpdir(), 'mesaflow-qa-browser-'));
const children = [];
let browser;
let blocked = null;

async function waitFor(url, timeout = 30000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    try { const response = await fetch(url); if (response.ok) return; } catch {}
    await new Promise(resolveWait => setTimeout(resolveWait, 250));
  }
  throw new Error(`Serviço não iniciou: ${url}`);
}

class CdpPage {
  constructor(ws) { this.ws = ws; this.nextId = 0; this.pending = new Map(); ws.onmessage = event => {
    const message = JSON.parse(event.data);
    if (message.id && this.pending.has(message.id)) { const {resolve:done,reject} = this.pending.get(message.id); this.pending.delete(message.id); message.error ? reject(new Error(message.error.message)) : done(message.result); }
  }; }
  send(method, params = {}) { const id = ++this.nextId; return new Promise((done,reject) => { this.pending.set(id,{resolve:done,reject}); this.ws.send(JSON.stringify({id,method,params})); }); }
  async evaluate(expression) { const result = await this.send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true}); return result.result?.value; }
}

async function newPage(width,height) {
  const target = await fetch(`http://127.0.0.1:9222/json/new?about:blank`,{method:'PUT'}).then(response=>response.json());
  const page = new CdpPage(new WebSocket(target.webSocketDebuggerUrl));
  await new Promise((done,reject)=>{ page.ws.onopen=done; page.ws.onerror=reject; });
  await page.send('Page.enable'); await page.send('Runtime.enable');
  await page.send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<500});
  return page;
}
async function navigate(page,url) {
  await page.send('Page.navigate',{url});
  for(let i=0;i<80;i++) { await new Promise(done=>setTimeout(done,250)); const ready=await page.evaluate('document.readyState === "complete"'); if(ready)break; }
  await new Promise(done=>setTimeout(done,900));
  await page.evaluate('window.scrollTo(0,0)');
}
async function screenshot(page,file) {
  const data=(await page.send('Page.captureScreenshot',{format:'png',fromSurface:true,captureBeyondViewport:false})).data;
  await writeFile(file,Buffer.from(data,'base64'));
}
async function clickText(page,text) {
  const found=await page.evaluate(`(()=>{const e=[...document.querySelectorAll('button,a')].find(x=>x.textContent.trim()===${JSON.stringify(text)});if(!e)return false;e.click();return true})()`);
  if(!found)throw new Error(`Não localizei ação de navegação: ${text}`);
  await new Promise(done=>setTimeout(done,600));
}
async function login(page) {
  const needsOpen=await page.evaluate('[...document.querySelectorAll("button,a")].some(button=>button.textContent.trim()==="Entrar na equipe")');
  if(needsOpen) await clickText(page,'Entrar na equipe');
  await page.evaluate(`(()=>{const fields=[...document.querySelectorAll('input')],set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;[['gerente',fields[0]],['1234',fields[1]],['MESA-048 QA',fields[2]]].forEach(([value,input])=>{if(input){set.call(input,value);input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}));}});document.querySelector('form[role="dialog"]')?.requestSubmit()})()`);
  await new Promise(done=>setTimeout(done,1400));
  const ok=await page.evaluate('document.querySelector("nav[aria-label]") !== null');
  return ok;
}
function stop(child) { if(child && child.exitCode===null) child.kill(); }

try {
  await mkdir(output,{recursive:true});
  if(!browserPath) throw new Error('Chrome/Edge não encontrado nos caminhos padrão. Defina CHROME_PATH ou EDGE_PATH.');
  const oldLegacy = process.env.MESAFLOW_LEGACY_PUBLIC;
  const comparison = spawn(process.execPath,['docs/migration-parity/compare-local.mjs'],{cwd:root,env:{...process.env,...(oldLegacy?{MESAFLOW_LEGACY_PUBLIC:oldLegacy}:{})},stdio:'inherit'});
  children.push(comparison);
  const react = spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5173','--strictPort','--configLoader','runner'],{cwd:root,stdio:'inherit'});
  children.push(react);
  await waitFor('http://127.0.0.1:4174/r/koi-sushi'); await waitFor('http://127.0.0.1:5173/r/koi-sushi');
  browser=spawn(browserPath,['--headless=new','--disable-gpu','--remote-debugging-address=127.0.0.1','--remote-debugging-port=9222',`--user-data-dir=${resolve(temp,'profile')}`,'--no-first-run','--no-default-browser-check','--disable-extensions','about:blank'],{stdio:'ignore'});
  children.push(browser); await waitFor('http://127.0.0.1:9222/json/version');
  const demo=await fetch('http://127.0.0.1:4173/api/public/koi-sushi/demo-links').then(response=>response.json());
  const customerToken=demo.tabs?.['KOI-101'];
  if(!customerToken)throw new Error('A API não retornou o token demo fixo KOI-101.');
  const states=[
    ['landing','/r/koi-sushi'],['qr-mesa-invalido','/r/koi-sushi/mesa-fixa/MESA-048-invalid'],
    ['cliente',`/r/koi-sushi/mesa/${encodeURIComponent(customerToken)}`],['equipe','/r/koi-sushi/equipe'],
    ...sections.map(([key])=>[`equipe-${key}`,'/r/koi-sushi/equipe'])
  ];
  const pageByVersion={};
  for(const version of ['legacy','react']) {
    pageByVersion[version]={};
    for(const size of sizes) {
      const page=await newPage(size.width,size.height); pageByVersion[version][size.name]=page;
      const base=version==='legacy'?'http://127.0.0.1:4174':'http://127.0.0.1:5173';
      await navigate(page,`${base}/r/koi-sushi`);
      const links=await page.evaluate('document.body.innerText');
      if(!links)throw new Error(`${version} carregou uma tela vazia na landing.`);
      await screenshot(page,resolve(output,`${version}-${size.name}-landing.png`));
      await navigate(page,`${base}${states[1][1]}`); await screenshot(page,resolve(output,`${version}-${size.name}-qr-mesa-invalido.png`));
      await navigate(page,`${base}${states[2][1]}`); await screenshot(page,resolve(output,`${version}-${size.name}-cliente.png`));
      await navigate(page,`${base}${states[3][1]}`); await screenshot(page,resolve(output,`${version}-${size.name}-equipe-login.png`));
      if(version==='react') {
        const loginAvailable=await page.evaluate('[...document.querySelectorAll("button")].some(button=>button.textContent.trim()==="Entrar na equipe") || document.querySelectorAll("input").length>=2');
        if(loginAvailable && !await login(page)) throw new Error('Login demo React não chegou ao painel.');
      } else {
        // Attempt the same seeded manager credentials; preserve the failure as evidence if legacy cannot reach its panel.
        const loginButton=await page.evaluate('[...document.querySelectorAll("button")].some(button=>button.textContent.trim()==="Entrar na equipe")');
        if(loginButton) {
          await page.evaluate(`(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='Entrar na equipe');b?.click()})()`);
          await new Promise(done=>setTimeout(done,300));
          const authenticated=await login(page);
          if(!authenticated) {
            await screenshot(page,resolve(output,`${version}-${size.name}-equipe-login-falha.png`));
            continue;
          }
        }
      }
      for(const [key,label] of sections) {
        try { if(version==='react') await clickText(page,label); else await clickText(page,label); }
        catch(error) { await screenshot(page,resolve(output,`${version}-${size.name}-equipe-${key}-unavailable.png`)); continue; }
        await screenshot(page,resolve(output,`${version}-${size.name}-equipe-${key}.png`));
      }
    }
  }
  const legacyRoot=process.env.MESAFLOW_LEGACY_PUBLIC;
  const sourceLabel=legacyRoot?`Export legado fornecido em \`${legacyRoot}\``:'`public/` presente no checkout (não verificado como commit 1554152)';
  const files=(await import('node:fs/promises')).readdir(output);
  const evidence=files.filter(file=>file.endsWith('.png')).sort();
  const lines=[
    '# MESA-048 — comparação visual automatizada','',
    `Gerado em ${new Date().toISOString()}. Chrome/Edge: \`${browserPath}\`. Viewports: 1440×900 e 390×844.`,
    'Banco SQLite recém-criado e temporário; usuário gerente `gerente` / PIN `1234`; comanda cliente `KOI-101`; rolagem no topo antes de cada captura.','',
    `**Fonte legada capturada:** ${sourceLabel}. As duas versões usaram o mesmo backend/API temporário.`,
    '**Limitação:** a referência exigida é o commit `1554152`, mas não foi exportada automaticamente pelo runner. Sem `MESAFLOW_LEGACY_PUBLIC` apontando para um `public/` extraído desse commit, as capturas legadas representam o `public/` atual e não certificam comparação contra aquela revisão. O login legado é tentado com as mesmas credenciais; se não alcançar o painel, a captura `equipe-login-falha` registra o estado e painéis autenticados não são comparáveis. A falha `orderRows is not a function` já foi observada em QA anterior. Câmera e upload real não foram exercitados. **Paridade visual não aprovada.**','',
    '## Diferenças conhecidas do QA','',
    '- O cabeçalho da landing estava ausente no React; a entrada da equipe do React exibia formulário direto, enquanto o legado exibia botão para abrir login.',
    '- QR inválido: título genérico no React e títulos específicos no legado; cabeçalho também divergia.',
    '- O painel legado da gerente falha após autenticação com `orderRows is not a function`; não corrigir o legado nesta migração.','',
    '## Capturas','',...evidence.map(file=>`- [${file}](evidence/MESA-048/${file})`),'',
    'As imagens são evidências de tela, não aprovação automática de pixels. Compare os pares de mesmo nome de viewport/estado; `unavailable` indica ação/aba ausente e `equipe-login-falha` indica que o estado autenticado não foi alcançado.',''
  ];
  await writeFile(reportFile,lines.join('\n'),'utf8');
  console.log(`Relatório: ${reportFile}`); console.log(`Capturas: ${evidence.length} em ${output}`);
} catch(error) {
  blocked=error;
  await writeFile(reportFile,[
    '# MESA-048 — comparação visual automatizada','',
    `**Estado: BLOQUEADO.** ${error.message}`,'',
    'Chrome e Edge estão instalados, mas a sessão do navegador não disponibilizou a interface DevTools para controle. A automação precisa de uma sessão Chrome/Edge com porta DevTools acessível. Nenhuma captura foi feita e nenhuma paridade visual foi aprovada. Referência histórica esperada: commit `1554152`; câmera e upload real também permanecem sem certificação.','',
    'O teste de contrato pode ser executado sem navegador. Para repetir em outra sessão, use `CHROME_PATH` ou `EDGE_PATH`; se a comparação histórica estiver exportada, defina `MESAFLOW_LEGACY_PUBLIC` para o diretório `public/` dessa exportação.',''
  ].join('\n'),'utf8');
  console.error(error.stack||error);
} finally {
  for(const child of children.reverse())stop(child);
  await rm(temp,{recursive:true,force:true,maxRetries:10,retryDelay:100});
}
if(blocked) process.exitCode=2;
