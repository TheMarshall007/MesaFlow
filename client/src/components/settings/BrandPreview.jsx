import {useState} from 'react';

export default function BrandPreview({name,color,logoUrl}){
  const [failedUrl,setFailedUrl]=useState('');
  const safeColor=/^#[0-9a-f]{6}$/i.test(color||'')?color:'#c9a66b';
  const imageUrl=/^https?:\/\//i.test(logoUrl||'')?logoUrl:'';
  return <aside className="brand-preview" aria-label="Prévia da identidade visual" style={{'--preview-color':safeColor}}>
    <p className="eyebrow">PRÉVIA</p>
    <div className="brand-preview-mark">
      {imageUrl&&failedUrl!==imageUrl?<img src={imageUrl} alt="" onError={()=>setFailedUrl(imageUrl)}/>:<span aria-hidden="true">{(name||'M').trim().charAt(0).toUpperCase()||'M'}</span>}
      <strong>{name||'Nome do restaurante'}</strong>
    </div>
    <small>A prévia acompanha os campos antes de salvar.</small>
  </aside>;
}
