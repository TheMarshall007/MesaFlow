import ManagementPanel from '../ui/ManagementPanel.jsx';
import {useEffect,useState} from 'react';
import {defaultOrderTiming,orderTimingStages} from '../../../../public/features/orders/timing.js';
import {requestJson} from '../../services/api.js';
import {staffApiPath} from '../../hooks/team/useStaffState.js';
import {useNotifications} from '../ui/NotificationProvider.jsx';
import FormField from '../ui/FormField.jsx';
import CheckboxField from '../ui/CheckboxField.jsx';
import SettingsFormActions from './SettingsFormActions.jsx';
import './order-timing-settings.css';

const labels={new:'Novo',preparing:'Preparando',ready:'Pronto'};
export default function OrderTimingSettings({slug,settings,onRefresh}){
  const {notify}=useNotifications();
  const [draft,setDraft]=useState(()=>settings||defaultOrderTiming());
  const [dirty,setDirty]=useState(false),[saving,setSaving]=useState(false);
  useEffect(()=>{if(!dirty)setDraft(settings||defaultOrderTiming());},[settings,dirty]);
  function updateLimit(stage,key,value){
    setDirty(true);
    setDraft(current=>({...current,stages:{...current.stages,[stage]:{...current.stages[stage],[key]:value===''?'':Number(value)}}}));
  }
  async function submit(event){
    event.preventDefault();
    if(orderTimingStages.some(stage=>{const {warningMinutes,lateMinutes}=draft.stages[stage];return !Number.isInteger(warningMinutes)||!Number.isInteger(lateMinutes)||warningMinutes<1||lateMinutes<=warningMinutes||lateMinutes>10080;})){
      notify('A atenção deve ser maior que zero e anterior ao atraso em cada etapa.',{type:'error'});return;
    }
    setSaving(true);
    try{
      await requestJson(staffApiPath(slug,'/order-timing'),{method:'PATCH',body:JSON.stringify(draft)});
      notify('Configuração de tempos salva.');
      await onRefresh();setDirty(false);
    }catch(error){notify(error.message,{type:'error'});}finally{setSaving(false);}
  }
  return <ManagementPanel type="settingsTiming" className="settings-section" id="settings-order-timing" heading="h3" eyebrow="OPERAÇÃO" title="Tempo dos pedidos" description="Defina a exibição e os limites usados pela gestão e pela cozinha.">
    <form className="order-timing-form" onSubmit={submit} noValidate>
      <CheckboxField label="Exibir tempo nos cartões" description="Mostra o tempo decorrido e os alertas por etapa." checked={draft.showElapsed} onChange={event=>{setDirty(true);setDraft(current=>({...current,showElapsed:event.target.checked}));}}/>
      <div className="order-timing-stages">{orderTimingStages.map(stage=><fieldset className="order-timing-fields" key={stage}><legend>{labels[stage]}</legend>
        <FormField>Atenção após (minutos)<input type="number" min="1" max="10079" step="1" value={draft.stages[stage].warningMinutes} onChange={event=>updateLimit(stage,'warningMinutes',event.target.value)}/></FormField>
        <FormField>Atraso após (minutos)<input type="number" min="2" max="10080" step="1" value={draft.stages[stage].lateMinutes} onChange={event=>updateLimit(stage,'lateMinutes',event.target.value)}/></FormField>
      </fieldset>)}</div>
      <SettingsFormActions><button className="button primary" type="submit" disabled={saving}>{saving?'Salvando…':'Salvar tempos'}</button></SettingsFormActions>
    </form>
  </ManagementPanel>;
}
