import {useNotifications} from '../../components/ui/NotificationProvider.jsx';
import OrderQueue from '../../components/orders/OrderQueue.jsx';
import useOrderViewPreferences from '../../hooks/team/useOrderViewPreferences.js';
import DialogActions from '../../components/ui/DialogActions.jsx';
import FeedbackMessage from '../../components/ui/FeedbackMessage.jsx';
import DialogHeader from '../../components/ui/DialogHeader.jsx';
import FormField from '../../components/ui/FormField.jsx';
import {useModalActions} from '../../components/ui/ModalProvider.jsx';
import ModalOverlay, {ModalCard} from '../../components/ui/ModalOverlay.jsx';
import {useCallback,useEffect,useMemo,useState} from 'react';

import {requestJson} from '../../services/api.js';



const staffPath=slug=>`/api/restaurants/${encodeURIComponent(slug)}/staff`;

function SuggestionDialog({products,eligibleProductIds,onClose,onSubmit}){
  const [productId,setProductId]=useState(''),[enabled,setEnabled]=useState(true),[reason,setReason]=useState(''),[saving,setSaving]=useState(false),[error,setError]=useState('');
  async function submit(event){event.preventDefault();setSaving(true);setError('');try{await onSubmit({productId:Number(productId),enabled,reason});onClose();}catch(saveError){setError(saveError.message);setSaving(false);}}
  return <ModalOverlay onDismiss={()=>{onClose();}}><ModalCard as="form" className="dialog-card kitchen-grouping-suggestion-form" role="dialog" aria-modal="true" aria-labelledby="kitchen-suggestion-title" onSubmit={submit}>
    <DialogHeader id="kitchen-suggestion-title" title="Sugerir agrupamento" onClose={onClose} eyebrow="SUGESTÃO PARA A GERÊNCIA"/>
    <FormField>Produto<select required value={productId} onChange={event=>{const next=event.target.value;setProductId(next);setEnabled(!eligibleProductIds.includes(Number(next)));}}><option value="">Escolha um produto</option>{products.filter(product=>product.available).map(product=><option value={product.id} key={product.id}>{product.name}{eligibleProductIds.includes(product.id)?' · Agrupável':''}</option>)}</select></FormField>
    <FormField>Sugestão<select value={enabled?'true':'false'} onChange={event=>setEnabled(event.target.value==='true')}><option value="true" disabled={eligibleProductIds.includes(Number(productId))}>Habilitar agrupamento</option><option value="false" disabled={!eligibleProductIds.includes(Number(productId))}>Desabilitar agrupamento</option></select></FormField>
    <FormField>Motivo (opcional)<textarea maxLength="500" value={reason} onChange={event=>setReason(event.target.value)} placeholder="Como o preparo poderia ser feito em lote?"/></FormField>
    {error&&<FeedbackMessage>{error}</FeedbackMessage>}<DialogActions><button className="button ghost" type="button" onClick={onClose}>Cancelar</button><button className="button primary" type="submit" disabled={saving||!productId}>{saving?'Enviando…':'Enviar recomendação'}</button></DialogActions>
  </ModalCard></ModalOverlay>;
}

export default function KitchenQueuePage({slug,initialState}){
  const {notify}=useNotifications();
  const {confirm:confirmModal}=useModalActions();
  const [data,setData]=useState(initialState),[suggesting,setSuggesting]=useState(false);
  const permissions=data.currentUser.permissions||{},grouping=data.kitchenGrouping||{enabled:false,eligibleProductIds:[]};
  const [preferences,setPreferences]=useOrderViewPreferences(slug,data.currentUser.id,'kitchen',Boolean(grouping.enabled));

  const load=useCallback(async()=>setData(await requestJson(`${staffPath(slug)}/state`)),[slug]);
  useEffect(()=>{
    const stream=new EventSource(`${staffPath(slug)}/events`);
    const refresh=()=>load().catch(error=>notify(error.message,{type:'error'}));
    const recoveryPoll=setInterval(refresh,10000);
    stream.addEventListener('orders_changed',refresh);stream.addEventListener('calls_changed',refresh);stream.addEventListener('kitchen_grouping_changed',refresh);stream.addEventListener('order_timing_changed',refresh);
    return ()=>{stream.close();clearInterval(recoveryPoll);};
  },[load,slug]);

  async function changeStatus(order,status){
    if(status==='cancelled'&&!(await confirmModal(`Cancelar o pedido #${order.id}? A ação ficará registrada no histórico.`)))return;
    try{await requestJson(`${staffPath(slug)}/orders/${order.id}`,{method:'PATCH',body:JSON.stringify({status})});await load();}
    catch(error){notify(error.message,{type:'error'});}
  }

  async function submitSuggestion(input){
    await requestJson(`${staffPath(slug)}/kitchen-grouping/recommendations`,{method:'POST',body:JSON.stringify(input)});
    notify('Recomendação enviada para a gerência.');
  }

  return <>
    <header className="topbar"><a className="wordmark" href={`/r/${encodeURIComponent(slug)}/equipe`}><span className="mark">M</span><span>{data.restaurant.name}</span></a><div className="top-meta"><span className="live-dot"/><span>Fila da cozinha ao vivo</span><button className="text-button" onClick={async()=>{try{await requestJson(`${staffPath(slug)}/logout`,{method:'POST'});location.assign(`/r/${encodeURIComponent(slug)}/equipe`);}catch(error){notify(error.message,{type:'error'});}}}>Sair</button></div></header>
    <main className="page kitchen-page"><section className="hero"><div><p className="eyebrow">COZINHA · {data.restaurant.name}</p><h1>Fila de preparo.</h1><p>Pedidos ativos, agrupados por estado.</p></div></section>
      <OrderQueue orders={data.orders} eligibleProductIds={grouping.eligibleProductIds} preferences={preferences} onPreferencesChange={setPreferences}
        permissions={permissions} onStatus={changeStatus} timing={data.orderTiming} allowGrouping={Boolean(permissions.kitchenQueue)}
        toolbarExtra={permissions.kitchenQueue&&!permissions.manageSettings?<button type="button" className="button small ghost" onClick={()=>setSuggesting(true)}>Sugerir produto</button>:null}/>
      <p className="footer-note">Avançar o preparo e confirmar a entrega dependem das permissões da equipe.</p>
    </main>
    {suggesting&&<SuggestionDialog products={data.products||[]} eligibleProductIds={grouping.eligibleProductIds||[]} onClose={()=>setSuggesting(false)} onSubmit={submitSuggestion}/>}
  </>;
}
