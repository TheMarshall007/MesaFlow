import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import React from 'react';
import {createServer} from 'vite';
import {effectiveStaffPermissions,extraPermissionsForRole,normalizeTeamSearch} from '../../client/src/services/team/team-access.js';

const dom=new JSDOM('<!doctype html><html><body></body></html>',{url:'http://127.0.0.1:5173/r/koi-sushi/gestao?ui=react'});
globalThis.window=dom.window;globalThis.document=dom.window.document;globalThis.HTMLElement=dom.window.HTMLElement;globalThis.Node=dom.window.Node;globalThis.FormData=dom.window.FormData;globalThis.IS_REACT_ACT_ENVIRONMENT=true;
Object.defineProperty(globalThis,'navigator',{configurable:true,value:dom.window.navigator});
const {render:baseRender,screen,fireEvent,cleanup,waitFor}=await import('@testing-library/react');
const vite=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom'});
const {default:TeamManagementPage}=await vite.ssrLoadModule('/src/pages/team/TeamManagementPage.jsx');
const {default:StaffEditorDialog}=await vite.ssrLoadModule('/src/components/team/StaffEditorDialog.jsx');
const {default:InviteActivationPage}=await vite.ssrLoadModule('/src/pages/team/InviteActivationPage.jsx');
const {default:StaffRolesSettings}=await vite.ssrLoadModule('/src/pages/settings/StaffRolesSettings.jsx');
const {default:ScrollList}=await vite.ssrLoadModule('/src/components/ui/ScrollList.jsx');
const {ModalProvider}=await vite.ssrLoadModule('/src/components/ui/ModalProvider.jsx');
const render=element=>baseRender(React.createElement(ModalProvider,null,element));
await vite.close();

const data={currentUser:{id:1},permissionCatalog:{viewOrders:'Ver pedidos',manageTeam:'Gerenciar equipe'},staff:[
  {id:1,display_name:'João Silva',full_name:'João da Silva',username:'joao',roleName:'Gerente',role:'manager',active:true,credentialReady:true,permissions:{manageTeam:true}},
  {id:2,display_name:'Ana',full_name:'Ana Costa',username:'ana.c',roleName:'Caixa',role:'cashier',active:true,credentialReady:false,inviteRequired:true,role_id:2,additionalPermissions:['viewOrders'],permissions:{viewOrders:true}}
],roles:[{id:1,name:'Gerente',active:true,protected:true,permissions:['manageTeam']},{id:2,name:'Caixa',active:true,protected:false,permissions:['viewOrders']}],devices:[]};

test('busca ignora acentos e filtra pelo estado/cargo da pessoa',()=>{
  assert.equal(normalizeTeamSearch('  JoÃO '),'joao');
  const view=render(React.createElement(TeamManagementPage,{slug:'koi-sushi',data,onRefresh:async()=>{}}));
  const search=screen.getByRole('searchbox',{name:'Buscar pessoa'});
  fireEvent.change(search,{target:{value:'convite pendente'}});
  assert.equal(screen.queryByText('João Silva'),null);
  assert.ok(screen.getByText('Ana'));
  fireEvent.change(search,{target:{value:'GERENTE'}});
  assert.ok(screen.getByText('João Silva'));
  assert.equal(screen.queryByText('Ana'),null);
  view.unmount();cleanup();
});

test('cargos protegidos não oferecem edição/arquivamento e permissões efetivas somam cargo e extras',()=>{
  assert.deepEqual(effectiveStaffPermissions(['viewOrders','manageTeam'],['viewOrders','manageSettings']),['viewOrders','manageTeam','manageSettings']);
  const view=render(React.createElement(TeamManagementPage,{slug:'koi-sushi',data,onRefresh:async()=>{}}));
  const protectedRow=document.querySelector('.row');
  assert.equal(protectedRow.querySelector('[data-role-edit]'),null);
  assert.equal(protectedRow.querySelector('[data-role-archive]'),null);
  view.unmount();cleanup();
});

test('editor bloqueia acesso herdado e remove da carga os extras que viraram herdados',async()=>{
  const staff={...data.staff[1],additionalPermissions:['viewOrders','manageTeam']};
  const view=render(React.createElement(StaffEditorDialog,{slug:'koi-sushi',mode:'member',staff,roles:[...data.roles,{id:3,name:'Supervisor',active:true,protected:false,permissions:['manageTeam']}],permissionCatalog:data.permissionCatalog,onClose:()=>{},onSaved:async()=>{}}));
  const inherited=screen.getByLabelText(/Ver pedidos/);
  assert.equal(inherited.checked,true);assert.equal(inherited.disabled,true);
  assert.deepEqual(extraPermissionsForRole(['viewOrders','manageTeam'],['manageTeam']),['viewOrders']);
  view.unmount();cleanup();
});

test('convite inválido exibe estado de erro recuperável',async()=>{
  globalThis.fetch=async()=>new Response(JSON.stringify({error:'Convite inválido, usado ou expirado'}),{status:410,headers:{'content-type':'application/json'}});
  const view=render(React.createElement(InviteActivationPage,{slug:'koi-sushi',token:'bad-token'}));
  await waitFor(()=>assert.ok(screen.getByRole('alert')));
  assert.match(screen.getByRole('alert').textContent,/Convite inválido, usado ou expirado/);
  assert.ok(screen.getByRole('link',{name:'Ir para o acesso da equipe'}));
  view.unmount();cleanup();
});

test('falha ao salvar acesso permanece no diálogo e apresenta a mensagem da API',async()=>{
  globalThis.fetch=async()=>new Response(JSON.stringify({error:'Cargo protegido do sistema'}),{status:409,headers:{'content-type':'application/json'}});
  const view=render(React.createElement(StaffEditorDialog,{slug:'koi-sushi',mode:'member',staff:data.staff[1],roles:data.roles,permissionCatalog:data.permissionCatalog,onClose:()=>{},onSaved:async()=>{}}));
  fireEvent.click(screen.getByRole('button',{name:'Configurar acesso'}));
  await waitFor(()=>assert.match(screen.getByRole('alert').textContent,/Cargo protegido do sistema/));
  view.unmount();cleanup();
});

test('ativação organiza confirmação e impede envio de senhas diferentes',async()=>{
  const calls=[];
  globalThis.fetch=async(url,options)=>{calls.push(String(url));return new Response(JSON.stringify({name:'Leonardo',username:'leonardo'}),{status:200,headers:{'content-type':'application/json'}});};
  const view=render(React.createElement(InviteActivationPage,{slug:'koi-sushi',token:'test-invite'}));
  const password=await screen.findByLabelText('Crie sua senha');
  const confirmation=screen.getByLabelText('Confirme a senha');
  const submit=screen.getByRole('button',{name:'Ativar e entrar'});
  assert.equal(password.type,'password');
  assert.equal(confirmation.type,'password');
  assert.ok(confirmation.compareDocumentPosition(submit)&window.Node.DOCUMENT_POSITION_FOLLOWING);
  fireEvent.click(screen.getByRole('button',{name:'Mostrar senha de criação'}));
  assert.equal(password.type,'text');
  assert.equal(confirmation.type,'password');
  fireEvent.click(screen.getByRole('button',{name:'Mostrar confirmação de senha'}));
  assert.equal(confirmation.type,'text');
  fireEvent.click(screen.getByRole('button',{name:'Ocultar senha de criação'}));
  assert.equal(password.type,'password');
  assert.equal(confirmation.type,'text');
  fireEvent.change(password,{target:{value:'senha-segura-1'}});
  fireEvent.change(confirmation,{target:{value:'senha-segura-2'}});
  fireEvent.click(submit);
  assert.ok(screen.getByText('As senhas não conferem.'));
  assert.equal(calls.filter(url=>url.includes('/invite/accept')).length,0);
  view.unmount();cleanup();
});
test('paginação filtra antes de dividir e permite alterar o tamanho',()=>{
  const staff=Array.from({length:25},(_,i)=>({...data.staff[1],id:i+10,display_name:'Pessoa '+String(i+1).padStart(2,'0'),full_name:'Pessoa '+String(i+1).padStart(2,'0'),username:'pessoa'+(i+1)}));
  const view=render(React.createElement(TeamManagementPage,{slug:'koi-sushi',data:{...data,staff},onRefresh:async()=>{}}));
  assert.ok(screen.getByText('Página 1 de 3'));
  assert.equal(screen.queryByText('Pessoa 11'),null);
  fireEvent.click(screen.getByRole('button',{name:'Próxima'}));
  assert.ok(screen.getByText('Pessoa 11'));
  fireEvent.change(screen.getByLabelText('Por página'),{target:{value:'20'}});
  assert.ok(screen.getByText('Página 1 de 2'));
  assert.ok(screen.getByText('Pessoa 20'));
  fireEvent.change(screen.getByRole('searchbox',{name:'Buscar pessoa'}),{target:{value:'pessoa25'}});
  assert.ok(screen.getByText('Pessoa 25'));
  assert.ok(screen.getByText('Página 1 de 1'));
  view.unmount();cleanup();
});

test('atalho de cargos e seção compartilhada preservam cargos protegidos',()=>{
  let opened=false;
  const view=render(React.createElement(TeamManagementPage,{slug:'koi-sushi',data,onRefresh:async()=>{},onRoles:()=>{opened=true;}}));
  fireEvent.click(screen.getByRole('button',{name:'Cargos e permissões'}));
  assert.equal(opened,true);
  assert.equal(screen.queryByRole('button',{name:'Criar cargo'}),null);
  view.unmount();
  const roles=render(React.createElement(StaffRolesSettings,{slug:'koi-sushi',data,onRefresh:async()=>{}}));
  const protectedRole=screen.getByText('Gerente').closest('article');
  assert.equal(protectedRole.querySelector('button'),null);
  assert.ok(screen.getByRole('button',{name:'Criar cargo'}));
  roles.unmount();cleanup();
});

test('acessos numéricos revogados não exibem zero e possuem ação de convite',()=>{
  const devices=Array.from({length:12},(_,i)=>({id:i+1,user_id:2,label:'Dispositivo '+i,active:i===0?1:0,created_at:'2026-12-01'}));
  const view=render(React.createElement(TeamManagementPage,{slug:'koi-sushi',data:{...data,devices},onRefresh:async()=>{}}));
  const panel=screen.getByText('Acessos da equipe').closest('section');
  assert.equal(panel.querySelectorAll('article').length,10);
  assert.ok(panel.querySelector('button.button.danger'));
  assert.equal(screen.getAllByRole('button',{name:'Liberar acesso'}).length,9);
  const pag=panel.querySelector('footer');
  const buttons=pag.querySelectorAll('button');
  assert.equal(buttons[0].disabled,true);assert.equal(buttons[1].disabled,false);
  fireEvent.click(buttons[1]);
  assert.equal(buttons[0].disabled,false);assert.equal(buttons[1].disabled,true);
  assert.equal(panel.querySelectorAll('article').length,2);
  view.unmount();cleanup();
});

test('lista rolável limita a altura aos dez primeiros elementos e reinicia a rolagem',()=>{
  const original=window.HTMLElement.prototype.getBoundingClientRect;
  window.HTMLElement.prototype.getBoundingClientRect=function(){
    const index=Number(this.dataset?.index);
    return Number.isFinite(index)?{top:index*30,bottom:index*30+25,height:25}:original.call(this);
  };
  try{
    const items=Array.from({length:15},(_,i)=>React.createElement('article',{key:i,'data-index':i},'Item '+i));
    const view=baseRender(React.createElement(ScrollList,{label:'Lista de teste',resetKey:1},items));
    const region=screen.getByRole('region',{name:'Lista de teste'});
    assert.equal(region.style.maxHeight,'303px');
    region.scrollTop=80;
    view.rerender(React.createElement(ScrollList,{label:'Lista de teste',resetKey:2},items));
    assert.equal(region.scrollTop,0);
    view.unmount();cleanup();
  }finally{window.HTMLElement.prototype.getBoundingClientRect=original;}
});

