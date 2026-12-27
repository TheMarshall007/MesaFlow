import ProductCard from './ProductCard.jsx';
export default function CustomerMenu({customer,discountFor,addProduct}){
  return <>
      {customer.categories.map(category=>{
        const products=customer.products.filter(product=>product.category_id===category.id);
        if(!products.length)return null;
        return <section className="menu-section" id={`cat-${category.id}`} key={category.id}><div className="section-heading"><h2>{category.name}</h2><span>{products.length} opções</span></div><div className="product-grid">{products.map(product=><ProductCard key={product.id} product={product} promotion={discountFor(product)} onAdd={addProduct}/>)}</div></section>;
      })}
  </>;
}
