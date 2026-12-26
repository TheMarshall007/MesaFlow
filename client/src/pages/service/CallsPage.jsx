import EmptyState from '../../components/ui/EmptyState.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';

function CallRow({call,onAction,canManage}){
  return <article className="row"><div className="row-main"><div className="row-title">Mesa {call.table_number} · {call.tab_code} <StatusBadge status={call.status}/></div><div className="row-sub">{call.message} · Responsável: {call.assigned_name||'equipe'}{call.claimed_name?` · Atendendo: ${call.claimed_name}`:''}</div></div>{canManage&&<div className="row-actions">{call.status==='open'&&<button className="button small" onClick={()=>onAction(call,'claim')}>Assumir</button>}{call.status!=='done'&&<button className="button small ghost" onClick={()=>onAction(call,'done')}>Concluir</button>}</div>}</article>;
}

export default function CallsPage({data,onAction}){
  const arrivals=data.arrivals||[],calls=data.calls||[];
  return <><section className="panel"><p className="eyebrow">CHEGADAS</p><h2>Clientes que acabaram de chegar</h2>{arrivals.length?arrivals.map(arrival=><article className="row" key={`arrival-${arrival.id}`}><div className="row-main"><div className="row-title">Mesa {arrival.table_number} · {arrival.tab_code}</div><div className="row-sub">{arrival.label||'Cliente iniciou a comanda pelo QR'} · Ainda sem pedido</div></div><div className="row-actions">{data.currentUser.permissions?.manageArrivals&&<button className="button small" onClick={()=>onAction(arrival,'arrival-done')}>Registrar atendimento</button>}</div></article>):<EmptyState>Nenhuma chegada aguardando atenção.</EmptyState>}</section><section className="panel"><p className="eyebrow">FILA COMPARTILHADA</p><h2>Chamados de atendimento</h2>{calls.length?calls.map(call=><CallRow key={call.id} call={call} onAction={onAction} canManage={Boolean(data.currentUser.permissions?.manageCalls)}/>):<EmptyState>Nenhum chamado pendente.</EmptyState>}</section></>;
}
