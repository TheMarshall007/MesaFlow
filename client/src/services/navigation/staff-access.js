export const staffSections=[
  ['overview','Visão geral',null],['tables','Mesas e comandas','viewOpenTabs'],['orders','Pedidos','viewOrders'],['calls','Chamados','viewCalls'],['menu','Cardápio','manageProducts'],['promos','Promoções','managePromotions'],['team','Equipe','manageTeam'],['settings','Configurações','manageSettings']
];
export function staffViewsFor(permissions={}){
  return staffSections.filter(([key,,permission])=>!permission||permissions[permission]||key==='tables'&&(permissions.openTabs||permissions.viewClosedTabs)||key==='calls'&&(permissions.manageCalls||permissions.manageArrivals)||key==='orders'&&(permissions.kitchenQueue||permissions.placeOrders));
}
export function initialStaffView(permissions={}){
  if(permissions.viewOpenTabs)return 'overview';
  if(permissions.openTabs||permissions.viewClosedTabs)return 'tables';
  if(permissions.viewCalls||permissions.manageCalls||permissions.manageArrivals)return 'calls';
  if(permissions.viewOrders||permissions.placeOrders||permissions.kitchenQueue)return 'orders';
  if(permissions.manageProducts)return 'menu';
  if(permissions.managePromotions)return 'promos';
  if(permissions.manageTeam)return 'team';
  if(permissions.manageSettings)return 'settings';
  return 'overview';
}
export function staffSessionExpired(error){return error?.status===401;}
