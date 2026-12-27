import {useState} from 'react';
import ModalOverlay,{ModalCard} from '../ui/ModalOverlay.jsx';
import DialogHeader from '../ui/DialogHeader.jsx';

export default function CardQrDialog({card,src,onClose}){
  const [failed,setFailed]=useState(false),[attempt,setAttempt]=useState(0);
  return <ModalOverlay onDismiss={onClose}>
    <ModalCard className="dialog-card card-qr-dialog" aria-labelledby="card-qr-title">
      <DialogHeader id="card-qr-title" eyebrow="QR INDIVIDUAL" title={card.label||card.code} onClose={onClose}/>
      <p className="subtle">Código {card.code}</p>
      {failed?<p role="alert">Não foi possível carregar o QR. Confira se o cartão está ativo e o modo de cartões está habilitado.</p>:
        <img className="card-qr-image" key={attempt} src={src} alt={'QR do cartão '+card.code} onError={()=>setFailed(true)}/>}
      {failed&&<button type="button" className="button ghost" onClick={()=>{setFailed(false);setAttempt(value=>value+1);}}>Tentar novamente</button>}
    </ModalCard>
  </ModalOverlay>;
}
