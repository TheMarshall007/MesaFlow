import PanelHeader from '../../components/ui/PanelHeader.jsx';
import {useState} from 'react';
import {money} from '../../../../public/shared/formatting.js';
import EmptyState from '../../components/ui/EmptyState.jsx';
import ProductEditorDialog from '../../components/menu/ProductEditorDialog.jsx';

export default function ProductCatalogPage({slug,data,onRefresh}){
  const [editing,setEditing]=useState(null);
  return <section className="panel"><PanelHeader><div><p className="eyebrow">CATÁLOGO</p><h2>Cardápio</h2><p className="subtle">Gerencie produtos, opções e disponibilidade.</p></div><button type="button" className="button small primary" onClick={()=>setEditing({})}>Adicionar produto</button></PanelHeader><div className="product-admin-grid">{data.products.length?data.products.map(product=><article className="product-admin-card" key={product.id}><span className={`product-availability-badge ${product.available?'is-available':'is-paused'}`}>{product.available?'Disponível':'Pausado'}</span>{product.imageUrl?<img className="product-admin-photo" src={product.imageUrl} alt=""/>:<div className="product-admin-photo placeholder">Sem foto</div>}<div className="product-admin-info"><div className="row-title">{product.name}{product.kind==='festival'&&<span className="status ready">Festival</span>}</div><div className="row-sub">{product.description} · {money(product.price_cents)}{product.festival_eligible?' · Elegível a benefício':''}</div><button type="button" className="button small ghost" onClick={()=>setEditing(product)}>Editar produto</button></div></article>):<EmptyState>Nenhum produto cadastrado.</EmptyState>}</div>{editing&&<ProductEditorDialog slug={slug} product={editing.id?editing:null} categories={data.categories} onClose={()=>setEditing(null)} onSaved={onRefresh}/>}</section>;
}
