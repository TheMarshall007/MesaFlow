import {useEffect,useId,useRef,useState} from 'react';

export default function ImagePickerField({label='Foto do produto',value,onChange,currentUrl,disabled=false}){
  const id=useId(),input=useRef(null);
  const [preview,setPreview]=useState('');
  useEffect(()=>{
    if(!value||typeof window.URL.createObjectURL!=='function'){setPreview('');return;}
    const url=window.URL.createObjectURL(value);setPreview(url);
    return ()=>window.URL.revokeObjectURL(url);
  },[value]);
  function clear(){if(input.current)input.current.value='';onChange(null);}
  return <div className="image-picker-field">
    <div className="image-picker-preview">{(preview||currentUrl)?<img src={preview||currentUrl} alt="Prévia da foto"/>:<span>Sem foto</span>}</div>
    <div className="image-picker-controls">
      <label htmlFor={id} className="image-picker-label">{label}</label>
      <input ref={input} id={id} type="file" accept="image/jpeg,image/png,image/webp" disabled={disabled} onChange={event=>onChange(event.target.files?.[0]||null)}/>
      <small>JPEG, PNG ou WebP, até 8 MB.</small>
      {value&&<button type="button" className="button small ghost" onClick={clear} disabled={disabled}>Remover seleção</button>}
    </div>
  </div>;
}
