import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {createServer} from 'vite';

const vite=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom'});
const {default:ManagementPanel}=await vite.ssrLoadModule('/src/components/ui/ManagementPanel.jsx');
await vite.close();

test('painel de gestão usa título por tipo, ações e conteúdo próprios',()=>{
  const html=renderToStaticMarkup(React.createElement(ManagementPanel,{type:'tables',actions:React.createElement('button',null,'Entregar cartão')},React.createElement('p',null,'Mesas cadastradas')));
  assert.match(html,/Mesas e comandas/);assert.match(html,/management-panel-actions/);assert.match(html,/Entregar cartão/);assert.match(html,/Mesas cadastradas/);
  const sub=renderToStaticMarkup(React.createElement(ManagementPanel,{type:'settings',title:'Configuração',heading:'h3',id:'config'}));
  assert.match(sub,/<h3>Configuração<\/h3>/);assert.match(sub,/id="config"/);assert.doesNotMatch(sub,/management-panel-actions/);
});
