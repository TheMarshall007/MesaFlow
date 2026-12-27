import DialogTotal from '../ui/DialogTotal.jsx';
import {money} from '../../../../public/shared/formatting.js';

export default function CustomerTabTotals({total,benefits,showBreakdown}){
  const savings=benefits.reduce((sum,b)=>sum+b.savings,0);
  return <section className="customer-tab-summary" aria-label="Resumo da comanda">
    {showBreakdown&&benefits.length>0&&<>
      <div className="customer-summary-row"><span>Total dos pedidos</span><strong>{money(total+savings)}</strong></div>
      {benefits.map(b=><div className="customer-summary-row customer-summary-benefit" key={b.key}>
        <span>{b.name}</span><strong>− {money(b.savings)}</strong>
      </div>)}
      {benefits.some(b=>b.catalogReference)&&<small>Alguns descontos usam o preço atual do cardápio como referência.</small>}
    </>}
    <DialogTotal label="Total da comanda" value={money(total)}/>
  </section>;
}
