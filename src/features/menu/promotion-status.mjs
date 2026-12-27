// A mesma vigência usada pela fila de promoções do servidor.
export function promotionDisplayStatus(promotion,activeIds,now=new Date()){
  if(!promotion.active)return 'paused';
  const date=now.toISOString().slice(0,10);
  if(promotion.ends_on&&promotion.ends_on<date)return 'ended';
  if(promotion.starts_on>date)return 'scheduled';
  return activeIds.has(Number(promotion.id))?'live':'scheduled';
}
