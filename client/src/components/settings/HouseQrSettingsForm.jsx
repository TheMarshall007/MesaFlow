import FormField from '../ui/FormField.jsx';
import CheckboxField from '../ui/CheckboxField.jsx';
import SettingsFormActions from './SettingsFormActions.jsx';

const displayFields=[
  ['show_menu','Exibir cardápio','Permite consultar o catálogo.'],
  ['show_prices','Exibir preços','Mostra os preços dos produtos.'],
  ['show_items','Exibir itens','Mostra os itens lançados na comanda.'],
  ['show_total','Exibir total','Mostra o total da comanda.']
];
const actionFields=[
  ['allow_orders','Aceitar pedidos','Permite enviar pedidos pelo QR.'],
  ['allow_calls','Permitir chamados','Permite solicitar atendimento.']
];

export default function HouseQrSettingsForm({mode,onModeChange,values,onChange,onSubmit,saving}){
  function options(fields){
    return fields.map(([key,label,description])=><CheckboxField key={key} label={label} description={description} aria-label={label} checked={Boolean(values[key])} onChange={event=>onChange(current=>({...current,[key]:event.target.checked}))}/>);
  }
  return <form className="house-qr-form" onSubmit={onSubmit}>
    <FormField>Como os clientes acessam<select value={mode} onChange={event=>onModeChange(event.target.value)}>
      <option value="table">QR fixo em cada mesa</option>
      <option value="cards">Cartões físicos com QR individual</option>
    </select></FormField>
    <fieldset className="house-qr-options"><legend>Informações disponíveis</legend>{options(displayFields)}</fieldset>
    <fieldset className="house-qr-options"><legend>Ações do cliente</legend>{options(actionFields)}</fieldset>
    <SettingsFormActions><button className="button primary" type="submit" disabled={saving}>{saving?'Salvando…':'Salvar padrão'}</button></SettingsFormActions>
  </form>;
}
