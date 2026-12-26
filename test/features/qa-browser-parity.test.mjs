import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const runner=await readFile(new URL('../../docs/migration-parity/qa-browser-parity.mjs',import.meta.url),'utf8');
const local=await readFile(new URL('../../docs/migration-parity/compare-local.mjs',import.meta.url),'utf8');
const report=await readFile(new URL('../../docs/migration-parity/MESA-048-comparacao-visual.md',import.meta.url),'utf8');

test('runner exige navegador real e grava bloqueio sem aprovar paridade quando indisponível',()=>{
  assert.match(runner,/chrome\.exe/);
  assert.match(runner,/msedge\.exe/);
  assert.match(runner,/Estado: BLOQUEADO/);
  assert.match(runner,/process\.exitCode=2/);
  assert.match(runner,/não certificam comparação/);
});

test('runner registra falha de login legado e não tenta comparar abas autenticadas sem sessão',()=>{
  assert.match(runner,/equipe-login-falha/);
  assert.match(runner,/if\(!authenticated\)/);
  assert.match(runner,/painéis autenticados não são comparáveis/);
});

test('comparação fixa viewports, comanda seed, rolagem e lista de áreas da demanda',()=>{
  for(const value of ['1440x900','390x844','KOI-101','window.scrollTo(0,0)','landing','cliente','qr-mesa-invalido','tables','orders','calls','menu','promos','settings']) assert.ok(runner.includes(value),`runner não cobre ${value}`);
  assert.match(runner,/Emul.*device/);
  assert.match(runner,/equipe-login/);
});

test('servidor legado permite selecionar raiz exportada e mantém modo atual como fallback',()=>{
  assert.match(local,/MESAFLOW_LEGACY_PUBLIC/);
  assert.match(local,/resolve\(projectRoot, 'public'\)/);
});

test('relatório deixa explícitas referência histórica e ausência de aprovação visual',()=>{
  assert.match(report,/1554152/);
  assert.match(report,/nenhuma paridade visual foi aprovada/i);
});
