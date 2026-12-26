const labels={open:'Aberta',closed:'Encerrada',new:'Novo',preparing:'Preparando',ready:'Pronto',served:'Entregue',claimed:'Em atendimento',done:'Concluído',active:'Ativo'};

export default function StatusBadge({status,label}){
  return <span className={`status ${status}`}>{label||labels[status]||status}</span>;
}
