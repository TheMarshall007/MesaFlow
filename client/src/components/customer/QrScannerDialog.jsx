import {useEffect,useRef,useState} from 'react';

let decoderLoad;
function ensureQrDecoder(){
  if(window.jsQR)return Promise.resolve();
  if(!decoderLoad)decoderLoad=new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='/vendor/jsQR.js';script.onload=resolve;script.onerror=()=>reject(new Error('QR decoder unavailable'));document.head.append(script);});
  return decoderLoad;
}

export function resolveRestaurantQr(value,slug){
  try{
    const url=new URL(value,window.location.origin);
    const parts=url.pathname.split('/').filter(Boolean);
    if(parts[0]!=='r'||decodeURIComponent(parts[1]||'')!==slug||!['mesa-fixa','cartao','mesa'].includes(parts[2])||!parts[3])return null;
    return `${url.pathname}${url.search}${url.hash}`;
  }catch{return null;}
}

export default function QrScannerDialog({open,slug,onClose}){
  const videoRef=useRef(null),[status,setStatus]=useState('Aponte a câmera para o QR da mesa ou do cartão.');
  useEffect(()=>{
    if(!open)return;
    let stream=null,frame=0,running=true,busy=false;
    const detector='BarcodeDetector'in window?new BarcodeDetector({formats:['qr_code']}):null;
    const stop=()=>{running=false;window.cancelAnimationFrame?.(frame);stream?.getTracks().forEach(track=>track.stop());};
    const accept=value=>{
      if(!value)return;
      const path=resolveRestaurantQr(value,slug);
      if(!path){setStatus('Este QR não pertence a este restaurante.');return;}
      stop();window.location.assign(path);
    };
    const scan=async()=>{
      const video=videoRef.current;
      if(!running)return;
      try{
        if(video?.readyState>=HTMLMediaElement.HAVE_CURRENT_DATA&&!busy){
          busy=true;let raw;
          if(detector){raw=(await detector.detect(video))[0]?.rawValue;}
          else if(window.jsQR){const canvas=document.createElement('canvas'),scale=Math.min(1,960/Math.max(video.videoWidth,video.videoHeight));canvas.width=Math.max(1,Math.round(video.videoWidth*scale));canvas.height=Math.max(1,Math.round(video.videoHeight*scale));const context=canvas.getContext('2d',{willReadFrequently:true});context.drawImage(video,0,0,canvas.width,canvas.height);const pixels=context.getImageData(0,0,canvas.width,canvas.height);raw=window.jsQR(pixels.data,pixels.width,pixels.height)?.data;}
          if(raw)accept(raw);busy=false;
        }
      }catch{busy=false;setStatus('Não foi possível ler o QR. Tente aproximar ou escolha uma foto.');}
      if(running)frame=requestAnimationFrame(scan);
    };
    async function start(){
      if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia){setStatus('A câmera ao vivo precisa de HTTPS. Você também pode escolher uma foto do QR.');return;}
      if(!('BarcodeDetector'in window)){try{await ensureQrDecoder();}catch{setStatus('Leitor indisponível. Escolha uma foto do QR para continuar.');return;}}
      try{stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});if(!running){stream.getTracks().forEach(track=>track.stop());return;}if(videoRef.current){videoRef.current.srcObject=stream;await videoRef.current.play();}frame=requestAnimationFrame(scan);}
      catch(error){setStatus(error.name==='NotAllowedError'?'Acesso à câmera negado. Permita o uso ou escolha uma foto do QR.':'Não consegui abrir a câmera. Escolha uma foto do QR.');}
    }
    start();return stop;
  },[open,slug]);

  if(!open)return null;
  async function scanImage(event){
    const file=event.target.files?.[0];if(!file)return;
    try{
      await ensureQrDecoder();
      const bitmap=await createImageBitmap(file);let value;
      try{const canvas=document.createElement('canvas'),scale=Math.min(1,1400/Math.max(bitmap.width,bitmap.height));canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));const context=canvas.getContext('2d',{willReadFrequently:true});context.drawImage(bitmap,0,0,canvas.width,canvas.height);const pixels=context.getImageData(0,0,canvas.width,canvas.height);value=window.jsQR(pixels.data,pixels.width,pixels.height,{inversionAttempts:'attemptBoth'})?.data;}finally{bitmap.close();}
      const path=value&&resolveRestaurantQr(value,slug);
      if(!value)setStatus('Não encontrei um QR legível nessa foto. Escolha outra imagem.');else if(!path)setStatus('Este QR não pertence a este restaurante.');else window.location.assign(path);
    }catch{setStatus('Não consegui abrir essa foto. Escolha outra imagem.');}
    event.target.value='';
  }
  return <div className="landing-scanner-backdrop" role="presentation" onMouseDown={event=>{if(event.target===event.currentTarget)onClose();}}>
    <section className="landing-scanner panel" role="dialog" aria-modal="true" aria-labelledby="landing-scan-title">
      <button type="button" className="dialog-close" aria-label="Fechar leitor de QR" onClick={onClose}>×</button>
      <p className="eyebrow">ACESSO PELO QR</p><h2 id="landing-scan-title">Abra sua comanda</h2>
      <div className="landing-camera"><video ref={videoRef} muted playsInline aria-label="Prévia da câmera para leitura do QR"/></div>
      <p className="subtle" aria-live="polite">{status}</p>
      <label className="button ghost full landing-image-picker">Escolher imagem do QR<input type="file" accept="image/*" onChange={scanImage}/></label>
      <button type="button" className="button ghost full" onClick={onClose}>Voltar ao cardápio</button>
    </section>
  </div>;
}
