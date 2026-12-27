import PanelHeader from './PanelHeader.jsx';
import './management-panel.css';

const panels={
  tables:{eyebrow:'SALÃO',title:'Mesas e comandas'},
  tabHistory:{title:'Histórico de comandas'},
  orders:{eyebrow:'GESTÃO DO SALÃO',title:'Pedidos em andamento',description:'As opções de visualização são pessoais.'},
  arrivals:{eyebrow:'CHEGADAS',title:'Clientes que acabaram de chegar',description:'Aparecem quando alguém abre a comanda pelo QR e ainda não fez pedido. Isso não é um chamado.'},
  calls:{eyebrow:'FILA COMPARTILHADA',title:'Chamados de atendimento'},
  completedCalls:{title:'Concluídos recentemente',heading:'h3'},
  catalog:{eyebrow:'CATÁLOGO',title:'Cardápio',description:'Gerencie produtos, opções e disponibilidade.'},
  promotions:{eyebrow:'OFERTAS DA CASA',title:'Promoções',description:'Gerencie benefícios e preços especiais por produto e período.'},
  team:{eyebrow:'ACESSO DO RESTAURANTE',title:'Equipe, cargos e permissões',description:'Cada pessoa recebe as permissões do cargo e pode receber acessos extras.'},
  roles:{eyebrow:'CONFIGURAÇÃO DO RESTAURANTE',title:'Cargos'},
  devices:{eyebrow:'DISPOSITIVOS VINCULADOS',title:'Acessos da equipe'}
};

export default function ManagementPanel({type,title,eyebrow,description,heading,className='',actions,children,...props}){
  const defaults=panels[type]||{},Heading=heading||defaults.heading||'h2';
  const panelTitle=title??defaults.title,panelEyebrow=eyebrow??defaults.eyebrow,panelDescription=description??defaults.description;
  return <section className={['panel','management-panel',className].filter(Boolean).join(' ')} data-panel-type={type} {...props}>
    <PanelHeader>
      <div>{panelEyebrow&&<p className="eyebrow">{panelEyebrow}</p>}{panelTitle&&<Heading>{panelTitle}</Heading>}{panelDescription&&<p className="subtle">{panelDescription}</p>}</div>
      {actions&&<div className="management-panel-actions">{actions}</div>}
    </PanelHeader>
    {children}
  </section>;
}
