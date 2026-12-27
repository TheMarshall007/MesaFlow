import FormField from '../ui/FormField.jsx';

function TrashIcon(){
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 6h18M9 6V4h6v2M5 6l1 14h12l1-14M10 10v6M14 10v6"/></svg>;
}

export default function ProductOptionGroups({options,setOptions}){
  function updateGroup(index,change){
    setOptions(current=>current.map((group,i)=>i===index?{...group,...change}:group));
  }
  return <section className="product-option-groups">
    <div><h3>Opções para o cliente</h3><p className="subtle">Adicione grupos de escolha, como tipo de arroz ou tamanho.</p></div>
    {options.length?options.map((group,index)=><fieldset className="panel product-option-group catalog-option-group" key={index}>
      <legend>Grupo {index+1}</legend>
      <FormField>Nome do grupo<input required value={group.name} onChange={event=>updateGroup(index,{name:event.target.value})} placeholder="Ex.: Tipo de arroz"/></FormField>
      <div className="catalog-option-choices">
        {group.choices.map((choice,choiceIndex)=><div className="catalog-option-choice" key={choiceIndex}>
          <FormField>Escolha {choiceIndex+1}<input required value={choice} onChange={event=>updateGroup(index,{choices:group.choices.map((value,i)=>i===choiceIndex?event.target.value:value)})} placeholder="Ex.: Normal"/></FormField>
          <button type="button" className="catalog-option-delete" aria-label={`Remover escolha ${choiceIndex+1} do grupo ${index+1}`} title="Remover escolha" onClick={()=>updateGroup(index,{choices:group.choices.filter((_,i)=>i!==choiceIndex)})}><TrashIcon/></button>
        </div>)}
      </div>
      <div className="catalog-option-actions">
        <button type="button" className="button small ghost" onClick={()=>updateGroup(index,{choices:[...group.choices,'']})}>Adicionar escolha</button>
        <button type="button" className="button small ghost" onClick={()=>setOptions(current=>current.filter((_,i)=>i!==index))}>Remover grupo</button>
      </div>
    </fieldset>):<div className="product-option-empty">Sem opções configuradas. O produto será adicionado sem escolhas extras.</div>}
    <div className="catalog-option-actions"><button type="button" className="button small ghost" onClick={()=>setOptions(current=>[...current,{name:'',choices:['']}])}>Adicionar grupo</button></div>
  </section>;
}
