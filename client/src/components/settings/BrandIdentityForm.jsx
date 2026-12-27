import FormField from '../ui/FormField.jsx';
import BrandPreview from './BrandPreview.jsx';
import SettingsFormActions from './SettingsFormActions.jsx';
import './brand-identity-form.css';

export default function BrandIdentityForm({brand,onChange,onSubmit,saving}){
  const update=(key,value)=>onChange(current=>({...current,[key]:value}));
  return <form className="brand-identity-form" onSubmit={onSubmit}>
    <div className="brand-identity-fields">
      <FormField>Nome<input required maxLength="120" value={brand.name} onChange={event=>update('name',event.target.value)}/></FormField>
      <FormField>URL do logotipo<input inputMode="url" value={brand.logoUrl} onChange={event=>update('logoUrl',event.target.value)} placeholder="https://…"/></FormField>
      <FormField>Cor principal<span className="brand-color-control"><input type="color" aria-label="Cor principal" value={brand.primaryColor} onChange={event=>update('primaryColor',event.target.value)}/><span aria-hidden="true">{brand.primaryColor.toUpperCase()}</span></span></FormField>
      <p className="brand-color-hint">A cor é aplicada aos títulos, botões e realces após salvar.</p>
    </div>
    <BrandPreview name={brand.name} color={brand.primaryColor} logoUrl={brand.logoUrl}/>
    <SettingsFormActions><button className="button primary" type="submit" disabled={saving}>{saving?'Salvando…':'Salvar identidade'}</button></SettingsFormActions>
  </form>;
}
