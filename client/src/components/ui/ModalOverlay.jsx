import {createElement,useEffect,useRef} from 'react';
import {createPortal} from 'react-dom';
import './modal.css';

const openModals=[];
let previousOverflow='';
const focusable='button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),a[href],[tabindex]:not([tabindex="-1"])';

export default function ModalOverlay({children,onDismiss}){
  const overlay=useRef(null),dismiss=useRef(onDismiss);
  dismiss.current=onDismiss;
  useEffect(()=>{
    const element=overlay.current,previous=document.activeElement;
    if(!openModals.length){previousOverflow=document.body.style.overflow;document.body.style.overflow='hidden';}
    openModals.push(element);
    const candidates=()=>[...element.querySelectorAll(focusable)].filter(node=>node.getClientRects().length>0);
    const first=element.querySelector('input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled])')||candidates()[0];
    first?.focus({preventScroll:true});
    function handleKey(event){
      if(openModals.at(-1)!==element)return;
      if(event.key==='Escape'){event.preventDefault();event.stopPropagation();dismiss.current?.();return;}
      if(event.key!=='Tab')return;
      const items=candidates();
      if(!items.length){event.preventDefault();return;}
      if(event.shiftKey&&(document.activeElement===items[0]||!element.contains(document.activeElement))){event.preventDefault();items.at(-1).focus();}
      else if(!event.shiftKey&&(document.activeElement===items.at(-1)||!element.contains(document.activeElement))){event.preventDefault();items[0].focus();}
    }
    document.addEventListener('keydown',handleKey);
    return()=>{
      document.removeEventListener('keydown',handleKey);
      const index=openModals.indexOf(element);
      if(index!==-1)openModals.splice(index,1);
      if(!openModals.length)document.body.style.overflow=previousOverflow;
      if(previous?.isConnected)previous.focus({preventScroll:true});
    };
  },[]);
  return createPortal(<div ref={overlay} className="shared-modal-overlay" role="presentation" onMouseDown={event=>{if(event.target===event.currentTarget)dismiss.current?.();}}>{children}</div>,document.body);
}

export function ModalCard({as:Element='section',children,...props}){
  return createElement(Element,{role:'dialog','aria-modal':true,...props},children);
}
