export default function QuantityStepper({quantity,onDecrease,onIncrease,variant='customer',name='',children}){
  const staff=variant==='staff';
  return <div className={staff?'staff-order-stepper':'qty'}><button type="button" className={staff?'button small ghost':undefined} aria-label={staff?`Remover uma unidade de ${name}`:'Diminuir quantidade'} onClick={onDecrease}>−</button>{staff?<output>{quantity}</output>:<span>{quantity}</span>}<button type="button" className={staff?'button small':undefined} aria-label={staff?`Adicionar uma unidade de ${name}`:'Aumentar quantidade'} onClick={onIncrease}>+</button>{children}</div>;
}
