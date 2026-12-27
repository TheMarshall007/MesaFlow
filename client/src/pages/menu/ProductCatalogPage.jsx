import PanelHeader from '../../components/ui/PanelHeader.jsx';
import {useMemo,useState} from 'react';
import {money} from '../../../../public/shared/formatting.js';
import EmptyState from '../../components/ui/EmptyState.jsx';
import ProductEditorDialog from '../../components/menu/ProductEditorDialog.jsx';
import '../../components/menu/product-catalog.css';

const normalize=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase();

export default function ProductCatalogPage({slug,data,onRefresh}){
  const [editing,setEditing]=useState(null),[view,setView]=useState('cards');
  const [search,setSearch]=useState(''),[category,setCategory]=useState(''),[availability,setAvailability]=useState('');
  const categories=data.categories||[],products=data.products||[];
  const names=useMemo(()=>new Map(categories.map(item=>[String(item.id),item.name])),[categories]);
  const filtered=products.filter(product=>
    (!search||normalize(product.name).includes(normalize(search.trim())))&&
    (!category||(category==='none'?!product.category_id:String(product.category_id)===category))&&
    (!availability||(availability==='available'?Boolean(product.available):!product.available)));
  return <section className="panel catalog-products">
    <PanelHeader><div><p className="eyebrow">CATÁLOGO</p><h2>Cardápio</h2><p className="subtle">Gerencie produtos, opções e disponibilidade.</p></div>
      <button type="button" className="button primary" onClick={()=>setEditing({})}>Adicionar produto</button>
    </PanelHeader>
    <div className="catalog-products-toolbar">
      <label>Buscar produto<input type="search" value={search} placeholder="Nome do produto" onChange={event=>setSearch(event.target.value)}/></label>
      <label>Categoria<select value={category} onChange={event=>setCategory(event.target.value)}><option value="">Todas</option><option value="none">Sem categoria</option>{categories.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      <label>Disponibilidade<select value={availability} onChange={event=>setAvailability(event.target.value)}><option value="">Todas</option><option value="available">Disponível</option><option value="paused">Pausado</option></select></label>
      <div className="catalog-products-view" role="group" aria-label="Visualização do catálogo">
        <button type="button" className="button small ghost" aria-pressed={view==='cards'} onClick={()=>setView('cards')}>Cards</button>
        <button type="button" className="button small ghost" aria-pressed={view==='list'} onClick={()=>setView('list')}>Lista</button>
      </div>
    </div>
    <p className="catalog-products-count">{filtered.length} de {products.length} produtos</p>
    {filtered.length?<div className={'catalog-products-items is-'+view}>{filtered.map(product=>
      <article className="catalog-product" key={product.id}>
        <div className="catalog-product-photo">{product.imageUrl?<img src={product.imageUrl} alt=""/>:<span>Sem foto</span>}</div>
        <div className="catalog-product-info">
          <div className="catalog-product-tags"><span className={'product-availability-badge '+(product.available?'is-available':'is-paused')}>{product.available?'Disponível':'Pausado'}</span>
          {product.kind==='festival'&&<span className="status ready">Festival</span>}</div>
          <p className="catalog-product-category">{names.get(String(product.category_id))||'Sem categoria'}</p>
          <h3>{product.name}</h3>
          {product.description&&<p className="catalog-product-description">{product.description}</p>}
          <p className="catalog-product-price">{money(product.price_cents)}</p>
          {Boolean(product.festival_eligible)&&<small>Elegível a benefício de festival</small>}
        </div>
        <button type="button" className="button small ghost catalog-product-edit" onClick={()=>setEditing(product)}>Editar produto</button>
      </article>)}</div>:<EmptyState>{products.length?'Nenhum produto encontrado com estes filtros.':'Nenhum produto cadastrado.'}</EmptyState>}
    {editing&&<ProductEditorDialog slug={slug} product={editing.id?editing:null} categories={categories} onClose={()=>setEditing(null)} onSaved={onRefresh}/>}
  </section>;
}
