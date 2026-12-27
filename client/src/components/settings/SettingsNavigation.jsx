import {useState} from 'react';
import './settings-navigation.css';

export const settingsGroups=[
  {label:'Restaurante',sections:[['brand','Identidade visual']]},
  {label:'Equipe',sections:[['roles','Cargos e permissões']]},
  {label:'QR Codes',sections:[['qr','Padrão da casa'],['tables','Regras por mesa'],['cards','Cartões físicos']]},
  {label:'Operação',sections:[['timing','Tempo dos pedidos'],['grouping','Agrupamento da cozinha']]}
];

export default function SettingsNavigation({section,onSelect,rolesOnly=false,showGrouping=true,canManageTeam=true}){
  const groups=rolesOnly?[settingsGroups[1]]:settingsGroups.map(group=>({...group,sections:group.sections.filter(([key])=>(showGrouping||key!=='grouping')&&(canManageTeam||key!=='roles'))})).filter(group=>group.sections.length);
  const currentGroup=groups.find(group=>group.sections.some(([key])=>key===section))?.label;
  const [expanded,setExpanded]=useState(currentGroup);
  return <nav className="settings-navigation" aria-label="Seções de configurações">
    {groups.map(group=><div className={'settings-nav-group'+(expanded===group.label?' is-expanded':'')} key={group.label}>
      <span className="settings-nav-heading">{group.label}</span>
      <button type="button" className="settings-nav-toggle" aria-expanded={expanded===group.label} onClick={()=>setExpanded(expanded===group.label?null:group.label)}>{group.label}<span aria-hidden="true">{expanded===group.label?'−':'+'}</span></button>
      <div className="settings-nav-links">{group.sections.map(([key,label])=><button type="button" key={key} aria-current={section===key?'page':undefined} onClick={()=>{setExpanded(group.label);onSelect(key);}}>{label}</button>)}</div>
    </div>)}
  </nav>;
}
