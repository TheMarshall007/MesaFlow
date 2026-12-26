export default function StaffLayout({data,slug,views,activeView,onView,onLogout,children}){
  const user=data.currentUser,permissions=user.permissions||{};
  return <>
    <header className="topbar"><a className="wordmark" href={`/r/${encodeURIComponent(slug)}/equipe`}><span className="mark">M</span><span>{data.restaurant.name}</span></a><div className="top-meta"><span className="live-dot"/><span>Área da equipe</span></div></header>
    <main className="page">
      <section className="hero"><div><p className="eyebrow">{data.restaurant.name} · {permissions.manageTeam?'GESTÃO':'ÁREA DA EQUIPE'}</p><h1>{permissions.manageTeam?'Painel de gestão e operação.':'Painel da equipe.'}</h1><p>Olá, {user.name} · {user.roleName||user.role}</p></div><button type="button" className="button ghost" onClick={onLogout}>Sair</button></section>
      <nav className="tabs" aria-label="Áreas da equipe">{views.map(([key,label])=><button key={key} type="button" className={`tab-button ${activeView===key?'active':''}`} aria-current={activeView===key?'page':undefined} onClick={()=>onView(key)}>{label}</button>)}</nav>
      {children}
      <p className="footer-note">MesaFlow · painel do restaurante</p>
    </main>
  </>;
}
