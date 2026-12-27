export default function ViewModeToggle({value,onChange}){
  return <div className="filter-view-toggle" role="group" aria-label="Visualização">
    <button type="button" className="button small ghost" aria-pressed={value==='cards'} onClick={()=>onChange('cards')}>Cards</button>
    <button type="button" className="button small ghost" aria-pressed={value==='list'} onClick={()=>onChange('list')}>Lista</button>
  </div>;
}
