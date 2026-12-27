import {useLayoutEffect,useRef,useState} from 'react';
import './scroll-list.css';

export default function ScrollList({children,label,className='',visibleItems=10,resetKey}){
  const region=useRef(null),list=useRef(null);
  const [maxHeight,setMaxHeight]=useState(null);
  useLayoutEffect(()=>{
    const element=list.current;
    if(!element)return;
    function measure(){
      const items=Array.from(element.children);
      if(items.length<=visibleItems){setMaxHeight(null);return;}
      const first=items[0].getBoundingClientRect();
      const last=items[visibleItems-1].getBoundingClientRect();
      const height=Math.ceil(last.bottom-first.top)+8;
      if(height>4)setMaxHeight(previous=>previous===height?previous:height);
    }
    measure();
    const observer=typeof ResizeObserver==='undefined'?null:new ResizeObserver(measure);
    observer?.observe(element);
    Array.from(element.children).slice(0,visibleItems).forEach(item=>observer?.observe(item));
    window.addEventListener('resize',measure);
    return ()=>{observer?.disconnect();window.removeEventListener('resize',measure);};
  },[children,visibleItems]);
  useLayoutEffect(()=>{if(region.current)region.current.scrollTop=0;},[resetKey]);
  return <div ref={region} className="themed-scroll-list" role="region" aria-label={label} tabIndex={maxHeight?0:undefined} style={maxHeight?{maxHeight}:undefined}>
    <div ref={list} className={className}>{children}</div>
  </div>;
}

