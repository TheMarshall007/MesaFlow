import StatusBadge from '../ui/StatusBadge.jsx';
export default function OrderCard({title,status,statusContent,children,actions,className='row'}){
  return <article className={className}><div className="row-main"><div className="row-title">{title} {statusContent??<StatusBadge status={status}/>}</div>{children}</div>{actions}</article>;
}
