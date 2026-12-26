import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const reactCss=await readFile(new URL('../../client/src/styles/customer/landing.css',import.meta.url),'utf8');
const sharedLandingCss=await readFile(new URL('../../public/landing/landing.css',import.meta.url),'utf8');
const main=await readFile(new URL('../../client/src/main.jsx',import.meta.url),'utf8');

test('paridade da cena de atendimento preserva colunas no desktop e empilhamento móvel',()=>{
  assert.match(main,/public\/landing\/landing\.css/,'React deve carregar a folha de landing compartilhada com o legado');
  assert.match(reactCss,/\.story-section--editorial:has\(>\.story-section-inner>\.service-demo\) \.service-demo\{grid-column:2;grid-row:2/);
  assert.match(reactCss,/\.story-section--editorial:has\(>\.story-section-inner>\.service-demo\) \.story-service-visual\{grid-column:1;grid-row:1 \/ span 2/);
  assert.match(sharedLandingCss,/\.story-section--modes \.story-section-inner\{grid-template-columns:minmax\(0,\.86fr\) minmax\(0,1\.14fr\)/,'o legado reserva a coluna direita para as modalidades no desktop');
  assert.match(reactCss,/\.story-section--modes \.story-section-inner>\.story-modes\{grid-column:2;grid-row:1/,'cartões devem ficar à direita do texto no desktop');
  assert.match(reactCss,/@media\(max-width:700px\)\{\.story-section--modes \.story-section-inner>\.story-modes\{grid-column:1;grid-row:auto;width:100%/,'cartões devem seguir o texto sem corte em tela móvel');
  assert.match(sharedLandingCss,/\.story-section--editorial \.story-section-inner\{display:flex;flex-direction:column;align-items:stretch;gap:14px/,
    'o breakpoint móvel da landing precisa empilhar a composição editorial');
  assert.match(sharedLandingCss,/@media\(max-width:700px\)[\s\S]*?\.story-service-visual\{width:100%;margin-left:0;height:auto;aspect-ratio:1\.16/,
    'a arte de atendimento deve preencher a largura móvel sem o deslocamento desktop');
});
