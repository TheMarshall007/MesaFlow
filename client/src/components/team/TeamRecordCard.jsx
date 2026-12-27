export default function TeamRecordCard({title,subtitle,status,actions}){
  return <article className="row staff-member team-record-card">
    <div className="row-main"><div className="row-title">{title} {status}</div><div className="row-sub">{subtitle}</div></div>
    {actions&&<div className="row-actions">{actions}</div>}
  </article>;
}
