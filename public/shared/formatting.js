export const money=c=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format((Number(c)||0)/100);
export const esc=v=>String(v??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
export function fmtDate(value){return new Date(value.replace(' ','T')+'Z').toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});}
export function fmtDateTime(value){if(!value)return '—';return new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short'}).format(new Date(value.replace(' ','T')+'Z'));}
