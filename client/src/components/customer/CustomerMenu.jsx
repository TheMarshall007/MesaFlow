import ProductCard from './ProductCard.jsx';
export default function CustomerMenu({customer,discountFor,addProduct,canOrder}){
  return <>{customer.categories.map(category=>{
    const products=customer.products.filter(p=>p.category_id===category.id);
    if(!products.length)return null;
    return <section className="customer-category" id={`cat-${category.id}`} key={category.id}>
      <div className="customer-section-heading"><h2>{category.name}</h2><span>{products.length} opções</span></div>
      <div className="customer-dish-grid">{products.map(product=><ProductCard key={product.id} product={product} promotion={discountFor(product)} onAdd={addProduct} canOrder={canOrder}/>)}</div>
    </section>;
  })}</>;
}
