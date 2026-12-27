export const orderTimingStages=['new','preparing','ready'];
export function defaultOrderTiming(){
  return {showElapsed:true,stages:{
    new:{warningMinutes:5,lateMinutes:10},
    preparing:{warningMinutes:15,lateMinutes:25},
    ready:{warningMinutes:3,lateMinutes:5}
  }};
}
export function orderTimingLevel(elapsedMs,stage,settings){
  const limits=settings?.stages?.[stage]||defaultOrderTiming().stages[stage];
  if(!Number.isFinite(elapsedMs)||!limits)return 'unknown';
  if(elapsedMs>=limits.lateMinutes*60000)return 'late';
  if(elapsedMs>=limits.warningMinutes*60000)return 'warning';
  return 'normal';
}
