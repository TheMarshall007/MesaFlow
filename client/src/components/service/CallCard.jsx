import StatusBadge from '../ui/StatusBadge.jsx';
export default function CallCard({call,description,children,actions}){
  return <article className="row"><div className="row-main"><div className="row-title">Mesa {call.table_number} · {call.tab_code} <StatusBadge status={call.status}/></div>{description}{children}</div>{actions&&<div className="row-actions">{actions}</div>}</article>;
}
