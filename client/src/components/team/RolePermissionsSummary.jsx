export default function RolePermissionsSummary({permissions=[],catalog={}}){
  if(!permissions.length)return <span>Sem permissões atribuídas</span>;
  return <details className="role-permissions-summary">
    <summary>{permissions.length} {permissions.length===1?'permissão':'permissões'}</summary>
    <ul>{permissions.map(key=><li key={key}>{catalog[key]||key}</li>)}</ul>
  </details>;
}
