import {useEffect,useRef,useState} from 'react';
import StoryArt from './StoryArt.jsx';
export default function ServiceDemo({scene}){
  const [phase,setPhase]=useState('problem'),[progress,setProgress]=useState(0),[cycle,setCycle]=useState(0),root=useRef(null);
  useEffect(()=>{
    const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches||false;
    let timers=new Set(),interval=null,visible=false,disposed=false;
    const clearTimers=()=>{for(const timer of timers)clearTimeout(timer);timers.clear();if(interval){clearInterval(interval);interval=null;}};
    const schedule=(callback,delay)=>{const timer=setTimeout(()=>{timers.delete(timer);if(!disposed)callback();},delay);timers.add(timer);};
    const run=()=>{
      clearTimers();setCycle(value=>value+1);setPhase('problem');setProgress(0);const startedAt=Date.now();
      if(!reduced)interval=setInterval(()=>setProgress(value=>Math.max(value,Math.min(100,(Date.now()-startedAt)/220))),100);
      const change=(next,at)=>schedule(()=>{setPhase(next);if(reduced)setProgress(({sent:56,claimed:69,arrived:82})[next]);},at);
      change('sent',12200);change('claimed',15000);change('arrived',17800);
      schedule(()=>{if(interval){clearInterval(interval);interval=null;}setPhase(reduced?'arrived':'problem');setProgress(100);if(!reduced&&visible)schedule(run,1000);},22000);
    };
    const observer='IntersectionObserver'in window?new IntersectionObserver(entries=>{
      if(entries[0]?.isIntersecting){if(!visible){visible=true;run();}}
      else if(visible){visible=false;clearTimers();setPhase('problem');setProgress(0);}
    },{threshold:.3}):null;
    if(observer&&root.current)observer.observe(root.current);else{visible=true;run();}
    return()=>{disposed=true;visible=false;clearTimers();observer?.disconnect();};
  },[]);
  const label={problem:'Solicitar atendimento',sent:'Chamado enviado · aguardando atendimento',claimed:'Atendente a caminho',arrived:'Atendimento concluído'}[phase];
  return <><div className="service-demo" data-service-demo data-service-cycle={cycle} ref={root}><div className="service-steps"><p><strong>1 · O problema</strong><span>Você tenta chamar enquanto o atendente está ocupado.</span></p><p><strong>2 · Pelo celular</strong><span>Peça atendimento sem precisar levantar a mão.</span></p></div><p className="service-demo-kicker">PRÉVIA DO APLICATIVO</p><div className={`call-button service-demo-button ${phase==='sent'?'is-demo-pressed':''}`} aria-hidden="true">{label}</div><p className="service-demo-status" id="service-demo-note" aria-live="polite">{phase==='problem'?'Demonstração automática · nenhum chamado real será enviado.':phase==='sent'?'Chamado de exemplo enviado. Nenhum chamado real foi enviado.':phase==='claimed'?'Exemplo: a equipe está a caminho. Nenhum chamado real foi enviado.':'Exemplo concluído. Nenhum chamado real foi enviado.'}</p><div className="service-demo-progress" role="progressbar" aria-label="Progresso da demonstração" aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(progress)}><span style={{width:`${progress}%`}}/></div></div><div className="story-service-visual" data-story-reveal data-service-visual data-service-phase={phase}><StoryArt scene={{...scene,id:'request-service'}} layers={scene.layers} activePhase={phase==='problem'?'problem':'hidden'}/><StoryArt scene={{...scene,id:'service-passers',passersActive:phase==='problem'}} layers={[]} passers={scene.passers} activePhase={phase==='problem'?'passers':'hidden'}/><StoryArt scene={{...scene,id:'service-waiting'}} layers={scene.waitingLayers} activePhase={phase==='sent'||phase==='claimed'?'waiting':'hidden'}/><StoryArt scene={{...scene,id:'service-arrival'}} layers={scene.arrivalLayers} activePhase={phase==='arrived'?'arrival':'hidden'}/></div></>;
}

