export function createPermissionAccess({db,staffPermissionCatalog}){
  function effectivePermissions(user){
    const permissions=Object.fromEntries(Object.keys(staffPermissionCatalog).map(key=>[key,false]));
    if(user.role==='manager')return Object.fromEntries(Object.keys(permissions).map(key=>[key,true]));
    if(user.role_id)for(const row of db.prepare('SELECT permission_key FROM staff_role_permissions WHERE role_id=?').all(user.role_id))if(row.permission_key in permissions)permissions[row.permission_key]=true;
    let stored=[];try{stored=JSON.parse(user.additional_permissions_json||'[]');}catch{}
    if(Array.isArray(stored))for(const key of stored)if(key in permissions)permissions[key]=true;
    return permissions;
  }

  const can=(user,key)=>user.role==='manager'||effectivePermissions(user)[key]===true;
  const hasAdminAccess=user=>user.role==='manager'||['manageSettings','manageProducts','managePromotions','manageTables','manageTeam'].some(key=>effectivePermissions(user)[key]);

  return {effectivePermissions,can,hasAdminAccess};
}
