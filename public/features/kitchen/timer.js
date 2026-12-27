function parseOrderTimestamp(value){
  if(typeof value!=='string'||!value.trim())return null;
  const text=value.trim();
  const normalized=/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(?:\.\d+)?$/.test(text)?text.replace(' ','T')+'Z':text;
  const timestamp=Date.parse(normalized);
  return Number.isFinite(timestamp)?timestamp:null;
}

export function elapsedFromServerAnchor({startedAt,serverTimeMs,anchorPerformanceMs,nowPerformanceMs}){
  const startedAtMs=parseOrderTimestamp(startedAt);
  if(startedAtMs===null||!Number.isFinite(serverTimeMs)||!Number.isFinite(anchorPerformanceMs)||!Number.isFinite(nowPerformanceMs))return null;
  const elapsed=serverTimeMs+Math.max(0,nowPerformanceMs-anchorPerformanceMs)-startedAtMs;
  return Number.isFinite(elapsed)?Math.max(0,elapsed):null;
}

export function formatKitchenElapsed(elapsedMs){
  if(!Number.isFinite(elapsedMs)||elapsedMs<0)return '—';
  const totalSeconds=Math.floor(elapsedMs/1000),seconds=totalSeconds%60,totalMinutes=Math.floor(totalSeconds/60),pad=value=>String(value).padStart(2,'0');
  if(totalMinutes<60)return `${pad(totalMinutes)}:${pad(seconds)}`;
  return `${Math.floor(totalMinutes/60)}:${pad(totalMinutes%60)}:${pad(seconds)}`;
}

export function formatKitchenHoursMinutes(elapsedMs){
  if(!Number.isFinite(elapsedMs)||elapsedMs<0)return '—';
  const minutes=Math.floor(elapsedMs/60000);
  return String(Math.floor(minutes/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0');
}
