const phaseLabels={
  problem:'Solicitar atendimento',
  sent:'Chamado enviado · aguardando atendimento',
  claimed:'Atendente a caminho',
  arrived:'Atendimento concluído'
};

export function mountServiceDemo(root,{gsap=null,reducedMotion=false}={}){
  const demo=root?.querySelector('[data-service-demo]');
  const visual=root?.querySelector('[data-service-visual]');
  const button=demo?.querySelector('[data-demo-call]');
  const status=demo?.querySelector('.service-demo-status');
  if(!demo||!visual||!button||!status)return {destroy(){}};

  const scenes=new Map([...visual.querySelectorAll('[data-service-scene]')].map(node=>[node.dataset.serviceScene,node]));
  const passers=[...visual.querySelectorAll('[data-service-passer]')];
  const passersFrame=scenes.get('passers');
  const timers=new Set();
  const tweens=new Set();
  let visible=false,activeScene='problem',destroyed=false;

  function schedule(callback,delay){
    const timer=setTimeout(()=>{timers.delete(timer);if(!destroyed)callback();},delay);
    timers.add(timer);
  }
  function clearTimers(){for(const timer of timers)clearTimeout(timer);timers.clear();}
  function setScene(next){
    for(const [name,node] of scenes){
      if(name===next){
        if(gsap&&!reducedMotion&&activeScene!==next){
          gsap.killTweensOf(node);
          gsap.fromTo(node,{autoAlpha:0},{autoAlpha:1,duration:.78,ease:'power1.out',overwrite:true});
        }else if(!gsap||reducedMotion){node.style.opacity='1';node.style.visibility='visible';}
      }else if(gsap&&!reducedMotion){
        gsap.killTweensOf(node);
        gsap.to(node,{autoAlpha:0,duration:.72,ease:'power1.out',overwrite:true});
      }else{node.style.opacity='0';node.style.visibility='hidden';}
    }
    activeScene=next;
  }
  function stopPassers(){
    for(const tween of tweens)tween.kill();
    tweens.clear();
    for(const passer of passers){
      if(gsap)gsap.set(passer,{xPercent:0,autoAlpha:0});
      else{passer.style.opacity='0';passer.style.visibility='hidden';}
    }
    if(passersFrame){passersFrame.style.opacity='0';passersFrame.style.visibility='hidden';}
  }
  function pass(passer){
    if(!gsap||reducedMotion||!passersFrame)return;
    const rightToLeft=passer.dataset.servicePasser==='right-to-left';
    gsap.set(passersFrame,{autoAlpha:1});
    const tween=gsap.fromTo(passer,
      {xPercent:rightToLeft?110:-110,autoAlpha:0},
      {xPercent:rightToLeft?-250:250,autoAlpha:1,duration:2.8,ease:'power1.inOut',overwrite:true,onComplete:()=>gsap.set(passer,{autoAlpha:0})}
    );
    tweens.add(tween);
  }
  function setPhase(phase){
    visual.dataset.servicePhase=phase;
    button.dataset.demoPhase=phase;
    button.textContent=phaseLabels[phase];
    button.classList.toggle('is-demo-pressed',phase==='sent');
    button.setAttribute('aria-pressed',String(phase==='sent'||phase==='claimed'));
    status.textContent=phase==='problem'
      ?'Demonstração automática · nenhum chamado real será enviado.'
      :phase==='sent'
        ?'Chamado de exemplo enviado. Nenhum chamado real foi enviado.'
        :phase==='claimed'
          ?'Exemplo: a equipe está a caminho. Nenhum chamado real foi enviado.'
          :'Exemplo concluído. Nenhum chamado real foi enviado.';
    const nextScene=phase==='problem'?'problem':phase==='arrived'?'arrival':'waiting';
    setScene(nextScene);
    if(phase!=='problem')stopPassers();
  }
  function reset(){
    stopPassers();
    setPhase('problem');
  }
  function startCycle({repeat=!reducedMotion}={}){
    clearTimers();
    stopPassers();
    setPhase('problem');
    if(!reducedMotion){
      if(passers[0])schedule(()=>pass(passers[0]),750);
      if(passers[1])schedule(()=>pass(passers[1]),4100);
    }
    schedule(()=>setPhase('sent'),7300);
    schedule(()=>setPhase('claimed'),10100);
    schedule(()=>setPhase('arrived'),12900);
    schedule(()=>{
      reset();
      if(repeat&&visible)schedule(()=>startCycle({repeat:true}),1000);
    },17000);
  }
  const onClick=()=>{
    visible=true;
    startCycle({repeat:!reducedMotion});
  };
  button.addEventListener('click',onClick);

  let observer=null;
  if(!reducedMotion&&'IntersectionObserver'in window){
    observer=new IntersectionObserver(entries=>{
      const entry=entries[0];
      if(entry.isIntersecting){
        if(!visible){visible=true;startCycle({repeat:true});}
      }else if(visible){
        visible=false;clearTimers();reset();
      }
    },{threshold:.3});
    observer.observe(visual);
  }else if(!reducedMotion){
    visible=true;startCycle({repeat:true});
  }

  return {destroy(){
    destroyed=true;visible=false;clearTimers();stopPassers();observer?.disconnect();button.removeEventListener('click',onClick);
  }};
}
