export function parseTimestamp(value){
  if(typeof value!=='string'||!value.trim())return NaN;
  const text=value.trim(),normalized=/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(?:\.\d+)?$/.test(text)?text.replace(' ','T')+'Z':text;
  return Date.parse(normalized);
}
export function formatDateTime(value,fallback=''){
  const stamp=parseTimestamp(value);return Number.isFinite(stamp)?new Date(stamp).toLocaleString('pt-BR'):fallback;
}
