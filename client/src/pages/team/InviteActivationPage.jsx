import {useNotifications} from '../../components/ui/NotificationProvider.jsx';
import FeedbackMessage from '../../components/ui/FeedbackMessage.jsx';
import PasswordConfirmationFields from '../../components/ui/PasswordConfirmationFields.jsx';
import {useEffect,useState} from 'react';
import {requestJson} from '../../services/api.js';

export default function InviteActivationPage({slug,token}){
  const {notify}=useNotifications();
  const [invite,setInvite]=useState(null),[loading,setLoading]=useState(true),[password,setPassword]=useState(''),[confirm,setConfirm]=useState(''),[error,setError]=useState(''),[saving,setSaving]=useState(false);
  useEffect(()=>{let active=true;requestJson(`/api/restaurants/${encodeURIComponent(slug)}/invite/inspect?token=${encodeURIComponent(token)}`).then(result=>{if(active)setInvite(result);}).catch(loadError=>{if(active)setError(loadError.message);}).finally(()=>{if(active)setLoading(false);});return()=>{active=false;};},[slug,token]);
  async function submit(event){event.preventDefault();setError('');if(password!==confirm){notify('As senhas não conferem.',{type:'error'});return;}setSaving(true);try{const result=await requestJson(`/api/restaurants/${encodeURIComponent(slug)}/invite/accept`,{method:'POST',body:JSON.stringify({token,password})});window.location.assign(`/r/${encodeURIComponent(slug)}/${result.user.role==='manager'?'gestao':'equipe'}?ui=react`);}catch(acceptError){setError(acceptError.message);setSaving(false);}}
  return <main className="invite-activation-page"><section className="welcome"><p className="eyebrow">CONVITE DA EQUIPE</p><h1>Ative seu acesso.</h1><p>Este convite pessoal vincula sua conta a este dispositivo.</p></section>{loading?<section className="panel">Verificando convite…</section>:invite?<form className="invite-activation-card" onSubmit={submit}><p className="invite-identity">{invite.name} · @{invite.username}</p><PasswordConfirmationFields password={password} confirmation={confirm} onPasswordChange={setPassword} onConfirmationChange={setConfirm}/>{error&&<FeedbackMessage>{error}</FeedbackMessage>}<button type="submit" className="button primary" disabled={saving}>{saving?'Ativando…':'Ativar e entrar'}</button></form>:<section className="panel session-error" role="alert"><p className="eyebrow">CONVITE INDISPONÍVEL</p><h2>Este convite não pode ser usado.</h2><p className="subtle">{error}. Peça ao gerente um novo convite.</p><a className="button primary" href={`/r/${encodeURIComponent(slug)}/equipe?ui=react`}>Ir para o acesso da equipe</a></section>}</main>;
}
