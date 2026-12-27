export const visibleFlag=value=>value!==false&&value!==0;
export const callLabels={open:'Chamado solicitado',claimed:'Garçom a caminho',done:'Atendimento concluído'};
export const orderLabels={new:'Novo',preparing:'Em preparo',ready:'Pronto',served:'Entregue',cancelled:'Cancelado'};
export function completedCallDelay(call,now=Date.now()){
  if(call?.status!=='done')return null;
  const raw=call.updated_at||call.updatedAt;
  if(!raw)return 0;
  const stamp=Date.parse(raw.includes('T')?raw:raw.replace(' ','T')+'Z');
  return Number.isFinite(stamp)?Math.max(0,15000-(now-stamp)):0;
}
