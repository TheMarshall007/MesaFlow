export function normalizeTeamSearch(value){
  return String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR').trim();
}

export function effectiveStaffPermissions(rolePermissions=[],additionalPermissions=[]){
  return [...new Set([...rolePermissions,...additionalPermissions])];
}

export function extraPermissionsForRole(selectedPermissions=[],rolePermissions=[]){
  const inherited=new Set(rolePermissions);
  return [...new Set(selectedPermissions)].filter(permission=>!inherited.has(permission));
}
