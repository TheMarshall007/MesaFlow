import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {JSDOM} from 'jsdom';
import {createServer} from 'vite';

const dom=new JSDOM('<!doctype html><html><body></body></html>',{url:'http://localhost'});
globalThis.window=dom.window;globalThis.document=dom.window.document;globalThis.HTMLElement=dom.window.HTMLElement;globalThis.FormData=dom.window.FormData;globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const {render:baseRender,fireEvent,screen,waitFor,cleanup,within}=await import('@testing-library/react');
const vite=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom'});
let SettingsPage;
try { ({default:SettingsPage}=await vite.ssrLoadModule('/src/pages/settings/RestaurantSettingsPage.jsx')); } finally {}
const {ModalProvider}=await vite.ssrLoadModule('/src/components/ui/ModalProvider.jsx');
const render=element=>baseRender(React.createElement(ModalProvider,null,element));
await vite.close();
const initial={currentUser:{permissions:{manageSettings:true,manageTables:true}},restaurant:{name:'Casa',primary_color:'#123456',logo_url:''},qrSettings:{qr_mode:'table',show_menu:true,show_prices:true,show_items:true,show_total:true,allow_orders:true,allow_calls:true},tables:[{id:2,number:2,area:'Sala',qrOverride:{show_menu:false,show_prices:true,show_items:true,show_total:true,allow_orders:false,allow_calls:true}}],products:[{id:4,name:'Lamen',kind:'menu'}],cards:[{id:9,code:'C009',label:'Mesa',active:false,assigned_tab_id:null}],kitchenGrouping:{eligibleProductIds:[],recommendations:[{id:7,productName:'Lamen',requestedEnabled:true,requestedByName:'Cozinha',reason:'Fila cheia'}]}};
let requests,refreshes,confirmResult,fetchError;
function mount(data=initial){requests=[];refreshes=0;confirmResult=true;fetchError=null;globalThis.fetch=async(path,options={})=>{requests.push({path,options,body:options.body?JSON.parse(options.body):null});return new Response(JSON.stringify(fetchError?{error:fetchError}:path.endsWith('/cards')?{count:2}:{}),{status:fetchError?400:200,headers:{'content-type':'application/json'}})};return render(React.createElement(SettingsPage,{slug:'casa',data,onRefresh:async()=>{refreshes++}}));}
test('salva identidade e padrão geral QR com payloads persistidos e mensagens',async()=>{mount();fireEvent.change(screen.getByLabelText('Nome'),{target:{value:'Casa Nova'}});fireEvent.click(screen.getByRole('button',{name:'Padrão da casa'}));fireEvent.click(within(document.querySelector('#settings-qr')).getByLabelText('Aceitar pedidos'));fireEvent.click(screen.getByRole('button',{name:'Salvar padrão'}));await waitFor(()=>assert.equal(requests.length,1));assert.match(requests[0].path,/qr-settings$/);assert.equal(requests[0].body.allow_orders,false);assert.match(screen.getByRole('status').textContent,/Padrão de QR atualizado/);fireEvent.click(screen.getByRole('button',{name:'Identidade visual'}));fireEvent.click(screen.getByRole('button',{name:'Salvar identidade'}));await waitFor(()=>assert.equal(requests.length,2));assert.deepEqual(requests[1].body,{name:'Casa Nova',primaryColor:'#123456',logoUrl:''});assert.match(screen.getByRole('status').textContent,/Identidade do restaurante atualizada/);assert.equal(refreshes,2);});
test('edita exceção por mesa e confirma remoção antes de restaurar padrão',async()=>{mount();fireEvent.click(screen.getByRole('button',{name:'Regras por mesa'}));const form=document.querySelector('#settings-table-overrides form');fireEvent.click(form.querySelector('input[name="allow_orders"]'));fireEvent.click(within(form).getByRole('button',{name:/Aplicar at/}));await waitFor(()=>assert.equal(requests.length,1));assert.equal(requests[0].body.tableId,2);assert.equal(requests[0].body.allow_orders,true);assert.match(screen.getByRole('status').textContent,/Exceção aplicada/);fireEvent.click(screen.getByRole('button',{name:'Usar padrão da casa'}));fireEvent.click(screen.getByRole('button',{name:'Confirmar'}));await waitFor(()=>assert.equal(requests.length,2));assert.deepEqual(requests[1].body,{resetTableId:2});assert.match(screen.getByRole('status').textContent,/Mesa voltou/);});
test('preserva mensagem de erro com acentos em português',async()=>{mount();fireEvent.click(screen.getByRole('button',{name:'Padrão da casa'}));fetchError='Não foi possível salvar a configuração.';fireEvent.click(screen.getByRole('button',{name:'Salvar padrão'}));await waitFor(()=>assert.equal(screen.getByRole('alert').textContent.includes(fetchError),true));});
test('cancelar reset não chama API; criar cartões e decidir agrupamento atualiza e notifica',async()=>{mount();fireEvent.click(screen.getByRole('button',{name:'Regras por mesa'}));confirmResult=false;fireEvent.click(screen.getByRole('button',{name:'Usar padrão da casa'}));fireEvent.click(screen.getByRole('button',{name:'Cancelar'}));assert.equal(requests.length,0);confirmResult=true;fireEvent.click(screen.getByRole('button',{name:'Cartões físicos'}));fireEvent.click(screen.getByRole('button',{name:'Cadastrar cartões'}));fireEvent.click(within(screen.getByRole('dialog',{name:'Cadastrar cartões'})).getByRole('button',{name:'Cadastrar cartões e QRs'}));await waitFor(()=>assert.equal(requests.length,1));assert.equal(requests[0].body.count,10);assert.equal(requests[0].body.prefix,'Cartão');assert.match(screen.getByRole('status').textContent,/2 cartões cadastrados/);fireEvent.click(screen.getByRole('button',{name:'Agrupamento da cozinha'}));fireEvent.click(screen.getByRole('button',{name:'Habilitar agrupamento'}));await waitFor(()=>assert.equal(requests.length,2));assert.equal(requests[1].body.enabled,true);fireEvent.click(screen.getByRole('button',{name:'Aprovar'}));await waitFor(()=>assert.equal(requests.length,3));assert.deepEqual(requests[2].body,{decision:'approved'});assert.match(screen.getByRole('status').textContent,/Recomendação aprovada/);assert.equal(refreshes,3);});

test.afterEach(()=>cleanup());

test('navegação preserva rascunhos e restringe cargos por permissão',()=>{
  mount();assert.equal(screen.queryByRole('button',{name:'Cargos e permissões'}),null);
  fireEvent.change(screen.getByLabelText('Nome'),{target:{value:'Rascunho'}});
  fireEvent.click(screen.getByRole('button',{name:'Padrão da casa'}));
  assert.equal(Boolean(screen.queryByRole('textbox',{name:'Nome'})),false);
  fireEvent.click(screen.getByRole('button',{name:'Identidade visual'}));
  assert.equal(screen.getByLabelText('Nome').value,'Rascunho');
});
test('acesso direto a cargos limita a navegação para gestão de equipe',()=>{
  const data={...initial,currentUser:{permissions:{manageTeam:true}},roles:[{id:1,name:'Gerente',active:true,protected:true,permissions:[]}],permissionCatalog:{}};
  render(React.createElement(SettingsPage,{slug:'casa',data,onRefresh:async()=>{},rolesOnly:true,initialSection:'roles'}));
  assert.ok(screen.getByRole('button',{name:'Criar cargo'}));
  assert.equal(Boolean(screen.queryByRole('button',{name:'Identidade visual'})),false);
  assert.equal(Boolean(screen.queryByRole('button',{name:'Padrão da casa'})),false);
});

test('prévia acompanha nome e cor sem salvar',()=>{
  mount();
  const preview=screen.getByLabelText('Prévia da identidade visual');
  fireEvent.change(screen.getByLabelText('Nome'),{target:{value:'Casa Nova'}});
  fireEvent.change(screen.getByLabelText('Cor principal'),{target:{value:'#abcdef'}});
  assert.equal(within(preview).getByText('Casa Nova').textContent,'Casa Nova');
  assert.equal(preview.style.getPropertyValue('--preview-color'),'#abcdef');
  assert.equal(requests.length,0);
});
test('opções QR usam campos acessíveis e cartões inativos não exibem zero',()=>{
  mount({...initial,cards:[{id:9,code:'C009',active:0,assigned_tab_id:0}]});
  fireEvent.click(screen.getByRole('button',{name:'Padrão da casa'}));
  assert.equal(screen.getByRole('checkbox',{name:'Aceitar pedidos'}).checked,true);
  fireEvent.click(screen.getByRole('button',{name:'Cartões físicos'}));
  assert.equal(screen.getByText('Inativo').closest('article').textContent.includes('0Mesa'),false);
  assert.equal(Boolean(screen.getByText('Inativo').closest('article').querySelector('.row-sub')),false);
});

test('configurações usam o painel de gestão compartilhado',()=>{
  mount();
  const panel=document.querySelector('[data-panel-type=settings]');
  assert.equal(Boolean(panel),true);
  assert.equal(within(panel).getByRole('heading',{name:'Configurações'}).textContent,'Configurações');
  assert.equal(within(panel).getByText('GERÊNCIA').textContent,'GERÊNCIA');
});

test('cartões de cargo resumem permissões e preservam proteção',()=>{
  const data={...initial,currentUser:{permissions:{manageTeam:true}},roles:[
    {id:1,name:'Gerente',active:true,protected:true,permissions:['viewOrders','manageTeam']},
    {id:2,name:'Garçom',active:true,protected:false,permissions:['viewOrders']}
  ],permissionCatalog:{viewOrders:'Ver pedidos',manageTeam:'Gerenciar equipe'}};
  render(React.createElement(SettingsPage,{slug:'casa',data,onRefresh:async()=>{},rolesOnly:true,initialSection:'roles'}));
  const manager=screen.getByText('Gerente').closest('article');
  assert.equal(within(manager).getByText('2 permissões').tagName,'SUMMARY');
  assert.equal(Boolean(within(manager).queryByRole('button',{name:'Editar'})),false);
  const server=screen.getByText('Garçom').closest('article');
  assert.equal(within(server).getByText('1 permissão').tagName,'SUMMARY');
  assert.equal(Boolean(within(server).getByRole('button',{name:'Editar'})),true);
});

test('nova regra por mesa permite ajustar opções no modal antes de salvar',async()=>{
  mount({...initial,tables:[...initial.tables,{id:1,number:1,area:'Salão'}]});
  fireEvent.click(screen.getByRole('button',{name:'Regras por mesa'}));
  fireEvent.click(screen.getByRole('button',{name:'Adicionar regra'}));
  const dialog=screen.getByRole('dialog',{name:'Adicionar regra'});
  fireEvent.click(within(dialog).getByRole('button',{name:'Adicionar regra'}));
  assert.equal(within(dialog).getByRole('alert').textContent,'Selecione uma mesa para adicionar a regra.');
  assert.equal(requests.length,0);
  fireEvent.change(within(dialog).getByLabelText('Mesa'),{target:{value:'1'}});
  fireEvent.click(within(dialog).getByLabelText('Aceitar pedidos'));
  fireEvent.click(within(dialog).getByRole('button',{name:'Adicionar regra'}));
  await waitFor(()=>assert.equal(requests.length,1));
  assert.equal(requests[0].body.tableId,1);
  assert.equal(requests[0].body.allow_orders,false);
  await waitFor(()=>assert.equal(Boolean(screen.queryByRole('dialog',{name:'Adicionar regra'})),false));
});

test('cargo mostra validação própria abaixo do nome sem enviar',()=>{
  const data={...initial,currentUser:{permissions:{manageTeam:true}},roles:[],permissionCatalog:{}};
  render(React.createElement(SettingsPage,{slug:'casa',data,onRefresh:async()=>{},rolesOnly:true,initialSection:'roles'}));
  fireEvent.click(screen.getByRole('button',{name:'Criar cargo'}));
  const dialog=screen.getByRole('dialog',{name:'Criar cargo'});
  fireEvent.click(within(dialog).getByRole('button',{name:'Criar cargo'}));
  assert.equal(within(dialog).getByRole('alert').textContent,'Você precisa preencher o nome do cargo.');
  assert.equal(document.activeElement.getAttribute('aria-invalid'),'true');
  fireEvent.change(dialog.querySelector('input[aria-invalid]'),{target:{value:'Recepção'}});
  assert.equal(Boolean(within(dialog).queryByRole('alert')),false);
});

test('QR é exibido em modal e cartões inativos não renderizam zero',()=>{
  mount({...initial,cards:[{id:9,code:'C009',active:0,assigned_tab_id:0},{id:10,code:'C010',active:1,assigned_tab_id:null}]});
  fireEvent.click(screen.getByRole('button',{name:'Cartões físicos'}));
  const inactive=screen.getByText('Inativo').closest('article');
  assert.equal(Boolean(within(inactive).queryByRole('button',{name:'Ver QR'})),false);
  assert.equal(inactive.querySelector('.row-actions').textContent,'AtivarExcluir');
  fireEvent.click(screen.getByRole('button',{name:'Ver QR'}));
  const dialog=screen.getByRole('dialog',{name:'C010'});
  assert.match(within(dialog).getByRole('img',{name:'QR do cartão C010'}).getAttribute('src'),/cards\/10\/qr\.svg$/);
  fireEvent.click(within(dialog).getByRole('button',{name:'Fechar',exact:true}));
  assert.equal(Boolean(screen.queryByRole('dialog',{name:'C010'})),false);
});

test('agrupamento destaca propostas e filtra produtos sem alterar decisões',async()=>{
  mount({...initial,products:[...initial.products,{id:5,name:'Chá verde',kind:'menu'}]});
  fireEvent.click(screen.getByRole('button',{name:'Agrupamento da cozinha'}));
  assert.ok(screen.getByRole('heading',{name:'Propostas da cozinha'}));
  fireEvent.change(screen.getByRole('searchbox',{name:'Buscar produto'}),{target:{value:'cha'}});
  const products=screen.getByRole('region',{name:'Produtos do cardápio'});
  assert.equal(Boolean(within(products).queryByText('Lamen',{selector:'.row-title'})),false);
  assert.ok(screen.getByText('Chá verde',{selector:'.row-title'}));
  fireEvent.click(screen.getByRole('button',{name:'Rejeitar'}));
  await waitFor(()=>assert.equal(requests.length,1));
  assert.deepEqual(requests[0].body,{decision:'rejected'});
});
