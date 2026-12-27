import {useId,useState} from 'react';

function VisibilityIcon({visible}){
  return <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {visible?<><path d="M3 3l18 18"/><path d="M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 5.2A11.8 11.8 0 0 1 12 5c5.5 0 9 7 9 7a15 15 0 0 1-3 3.8M6.2 6.2A17 17 0 0 0 3 12s3.5 7 9 7a9 9 0 0 0 4.1-1"/></>:<><path d="M3 12s3.5-7 9-7 9 7 9 7-3.5 7-9 7-9-7-9-7Z"/><circle cx="12" cy="12" r="3"/></>}
  </svg>;
}

export default function PasswordField({label,visibilityLabel,value,onChange,descriptionId,...inputProps}){
  const id=useId(),[visible,setVisible]=useState(false);
  return <div className="password-field">
    <label htmlFor={id}>{label}</label>
    <div className="password-field-control">
      <input {...inputProps} id={id} type={visible?'text':'password'} value={value} onChange={e=>onChange(e.target.value)} aria-describedby={descriptionId}/>
      <button type="button" className="password-eye" aria-label={`${visible?'Ocultar':'Mostrar'} ${visibilityLabel}`} aria-pressed={visible} onClick={()=>setVisible(v=>!v)}><VisibilityIcon visible={visible}/></button>
    </div>
  </div>;
}
