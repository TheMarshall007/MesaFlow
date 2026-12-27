import './pagination.css';

export default function Pagination({page,pageSize,total,onPageChange,onPageSizeChange}){
  const pages=Math.max(1,Math.ceil(total/pageSize));
  const current=Math.min(Math.max(page,1),pages);
  const first=total?(current-1)*pageSize+1:0;
  const last=Math.min(current*pageSize,total);
  return <footer className="pagination">
    <span className="subtle" aria-live="polite">Mostrando {first}–{last} de {total}</span>
    <div className="pagination-controls">
      <label>Por página <select value={pageSize} onChange={event=>onPageSizeChange(Number(event.target.value))}>{[10,20,50,100].map(size=><option key={size} value={size}>{size}</option>)}</select></label>
      <nav aria-label="Paginação"><button type="button" className="button small ghost" disabled={current===1} onClick={()=>onPageChange(current-1)}>Anterior</button><span>Página {current} de {pages}</span><button type="button" className="button small ghost" disabled={current===pages} onClick={()=>onPageChange(current+1)}>Próxima</button></nav>
    </div>
  </footer>;
}
