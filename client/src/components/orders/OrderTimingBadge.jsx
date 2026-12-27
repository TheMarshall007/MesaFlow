import {getServerClockAnchor} from '../../services/api.js';
import {elapsedFromServerAnchor,formatKitchenElapsed} from '../../../../public/features/kitchen/timer.js';
import {orderTimingLevel} from '../../../../public/features/orders/timing.js';

const labels={normal:'No prazo',warning:'Atenção',late:'Atrasado',unknown:'Tempo indisponível'};

export default function OrderTimingBadge({order,settings}){
  if(settings?.showElapsed===false)return null;
  const elapsed=elapsedFromServerAnchor({...getServerClockAnchor(),startedAt:order.updated_at,nowPerformanceMs:performance.now()});
  const level=orderTimingLevel(elapsed,order.status,settings);
  const time=elapsed===null?'—':formatKitchenElapsed(elapsed);
  return <span className={'order-timing-badge order-timing-'+level} role="timer" aria-label={'Tempo neste estado: '+time+' · '+labels[level]} title={'Tempo neste estado · '+labels[level]}>
    <svg viewBox="0 0 20 20" width="15" height="15" aria-hidden="true"><circle cx="10" cy="10" r="7.5" fill="none" stroke="currentColor" strokeWidth="1.6"/><path d="M10 5.5v5l3 2" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/></svg>
    <span>{time}</span>{(level==='warning'||level==='late')&&<small>{labels[level]}</small>}
  </span>;
}
