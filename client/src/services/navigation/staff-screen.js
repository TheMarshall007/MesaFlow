export function resolveStaffScreen(routeKind,permissions={}){
  if(routeKind==='manager'&&!permissions.manageTeam)return 'denied';
  if(permissions.kitchenQueue&&!permissions.viewOpenTabs)return 'kitchen';
  // The legacy portal always exposed its overview, even when no section permission was set.
  return 'staff';
}
