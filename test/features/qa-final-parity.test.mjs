import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';

const suites=[
  'test/features/qa-customer-parity.test.mjs',
  'test/features/qa-staff-parity.test.mjs',
  'test/features/qa-entry-parity.test.mjs',
  'test/features/react-portal.test.mjs',
  'test/features/react-service-parity.test.mjs',
  'test/features/react-kitchen-page.test.mjs',
  'test/features/react-table-operations.test.mjs',
  'test/features/react-promotions.test.mjs',
  'test/features/react-team-management-parity.test.mjs',
  'test/features/settings-react-parity.test.mjs',
  'test/features/qa-browser-parity.test.mjs'
];

test('MESA-058: valida fluxos React e contratos da comparação autenticada',()=>{
  const result=spawnSync(process.execPath,['--test','--test-concurrency=1',...suites],{
    encoding:'utf8',
    timeout:120_000
  });
  assert.equal(result.error,undefined,result.error?.message);
  assert.equal(result.status,0,`${result.stdout}\n${result.stderr}`);
});

test('MESA-058 documenta fonte, resultado de captura, bloqueios e pendências sem certificar paridade',async()=>{
  const {readFile}=await import('node:fs/promises');
  const report=await readFile(new URL('../../docs/migration-parity/MESA-058-consolidacao-qa.md',import.meta.url),'utf8');
  for(const phrase of ['QA MesaFlow 2026-12-26 auditoria visual.md','1554152','equipe-login-falha','Câmera','Upload','pendências','aceite humano']) assert.ok(report.includes(phrase),`relatório não registra: ${phrase}`);
});
