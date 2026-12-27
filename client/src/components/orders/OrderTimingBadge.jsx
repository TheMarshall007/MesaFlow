import {getServerClockAnchor} from '../../services/api.js';
import {elapsedFromServerAnchor,formatKitchenElapsed,formatKitchenHoursMinutes} from '../../../../public/features/kitchen/timer.js';
import {orderTimingLevel} from '../../../../public/features/orders/timing.js';

const labels={normal:'No prazo',warning:'Atenção',late:'Atrasado',unknown:'Tempo indisponível'};

export default function OrderTimingBadge({order,settings,compact=false}){
  if(settings?.showElapsed===false)return null;
  const elapsed=elapsedFromServerAnchor({...getServerClockAnchor(),startedAt:order.updated_at,nowPerformanceMs:performance.now()});
  const level=orderTimingLevel(elapsed,order.status,settings);
  const time=elapsed===null?'—':compact?formatKitchenHoursMinutes(elapsed):formatKitchenElapsed(elapsed);
  const description='Tempo neste estado: '+(compact&&elapsed!==null?time.replace(':',' h ')+' min':time)+' · '+labels[level];
  return <span className={'order-timing-badge order-timing-'+level+(compact?' order-timing-compact':'')} role="timer" aria-label={description} title={description}>
    {!compact&&<svg viewBox="0 0 20 20" width="15" height="15" aria-hidden="true"><circle cx="10" cy="10" r="7.5" fill="none" stroke="currentColor" strokeWidth="1.6"/><path d="M10 5.5v5l3 2" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/></svg>}
    <span>{time}</span>{!compact&&(level==='warning'||level==='late')&&<small>{labels[level]}</small>}
  </span>;
}
