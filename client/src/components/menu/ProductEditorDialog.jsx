import DialogActions from '../ui/DialogActions.jsx';
import FeedbackMessage from '../ui/FeedbackMessage.jsx';
import DialogHeader from '../ui/DialogHeader.jsx';
import ProductOptionGroups from './ProductOptionGroups.jsx';
import FormField from '../ui/FormField.jsx';
import ModalOverlay, {ModalCard} from '../ui/ModalOverlay.jsx';
import {useState} from 'react';
import CheckboxField from '../ui/CheckboxField.jsx';
import ImagePickerField from '../ui/ImagePickerField.jsx';
import './product-catalog.css';
import {requestJson} from '../../services/api.js';

const blankProduct={name:'',category_id:'',description:'',kind:'menu',requires_prep:1,price_cents:0,options:[],festival_eligible:0,sells_extra:1,available:1};

export default function ProductEditorDialog({slug,product,categories,onClose,onSaved}){
  const source=product||blankProduct;
  const [values,setValues]=useState({name:source.name,categoryId:source.category_id||'',description:source.description||'',kind:source.kind,requiresPrep:source.requires_prep!==0&&source.requires_prep!==false,price:(Number(source.price_cents||0)/100).toFixed(2),festivalEligible:Boolean(source.festival_eligible),sellsExtra:source.sells_extra!==0&&source.sells_extra!==false,available:source.available!==0&&source.available!==false});
  const [options,setOptions]=useState(()=>source.options||[]);
  const [image,setImage]=useState(null),[savedProductId,setSavedProductId]=useState(null),[saving,setSaving]=useState(false),[error,setError]=useState('');
  function update(key,value){setValues(current=>({...current,[key]:value}));}
  async function submit(event){
    event.preventDefault();setSaving(true);setError('');
    try{
      if(options.some(option=>!option.name.trim()||!option.choices.length||option.choices.some(choice=>!choice.trim())))throw new Error('Cada grupo precisa de um nome e pelo menos uma opção.');
      const groupNames=options.map(option=>option.name.trim().toLocaleLowerCase());
      if(new Set(groupNames).size!==groupNames.length||options.some(option=>{const choices=option.choices.map(choice=>choice.trim().toLocaleLowerCase());return new Set(choices).size!==choices.length;}))throw new Error('Os nomes dos grupos e as opções precisam ser diferentes.');
      const price=Number(values.price);
      if(!Number.isFinite(price)||price<0)throw new Error('Informe um preço válido.');
      const payload={name:values.name.trim(),categoryId:values.categoryId?Number(values.categoryId):null,description:values.description.trim(),kind:values.kind,requiresPrep:values.requiresPrep,priceCents:Math.round(price*100),options,festivalEligible:values.festivalEligible,sellsExtra:values.sellsExtra,available:values.available};
      const existingId=product?.id||savedProductId;
      const result=await requestJson(existingId?`/api/restaurants/${encodeURIComponent(slug)}/staff/products/${existingId}`:`/api/restaurants/${encodeURIComponent(slug)}/staff/products`,{method:existingId?'PATCH':'POST',body:JSON.stringify(payload)});
      const productId=existingId||result.id;
      if(!existingId)setSavedProductId(productId);
      if(image){const form=new FormData();form.set('image',image);await requestJson(`/api/restaurants/${encodeURIComponent(slug)}/staff/products/${productId}/image`,{method:'POST',body:form});}
      await onSaved();onClose();
    }catch(saveError){setError(saveError.message);setSaving(false);}
  }
  return <ModalOverlay onDismiss={()=>{if(!saving)onClose();}}><ModalCard as="form" className="dialog-card product-editor-dialog" role="dialog" aria-modal="true" aria-labelledby="product-editor-title" onSubmit={submit}>
    <DialogHeader id="product-editor-title" title={product?'Editar produto':'Adicionar produto'} onClose={onClose} eyebrow="CATÁLOGO" disabled={saving}/>
    <section className="product-editor-section"><h3>Identificação</h3><div className="product-editor-fields">
    <FormField>Nome<input required maxLength={120} value={values.name} onChange={event=>update('name',event.target.value)}/></FormField>
    <FormField>Categoria<select value={values.categoryId} onChange={event=>update('categoryId',event.target.value)}><option value="">Sem categoria</option>{categories.map(category=><option key={category.id} value={category.id}>{category.name}</option>)}</select></FormField>
    <FormField>Descrição<input maxLength={240} value={values.description} onChange={event=>update('description',event.target.value)}/></FormField>
    </div></section>
    <section className="product-editor-section"><h3>Tipo de produto</h3><div className="product-editor-fields"><FormField>Tipo<select value={values.kind} onChange={event=>{const kind=event.target.value;setValues(current=>({...current,kind,...(!product&&!savedProductId?{requiresPrep:kind!=='festival'}:{})}));}}><option value="menu">À la carte</option><option value="festival">Participante do festival</option></select></FormField>
    </div></section>
    <section className="product-editor-section"><h3>Preço</h3><FormField>Preço em reais<input required type="number" min="0" step="0.01" value={values.price} onChange={event=>update('price',event.target.value)}/></FormField>
    </section>
    <section className="product-editor-section"><h3>Configurações</h3><div className="product-editor-checks">
    <CheckboxField label="Exige preparo na cozinha" description="Desmarque para cobranças como a adesão ao festival. A mudança também atualiza pedidos em andamento." checked={values.requiresPrep} onChange={event=>update('requiresPrep',event.target.checked)}/>
    <CheckboxField label="Disponível no cardápio" description="" checked={values.available} onChange={event=>update('available',event.target.checked)}/>
    <CheckboxField label="Elegível a benefício de festival" description="" checked={values.festivalEligible} onChange={event=>update('festivalEligible',event.target.checked)}/>
    <CheckboxField label="Vender unidades acima do benefício" description="" checked={values.sellsExtra} onChange={event=>update('sellsExtra',event.target.checked)}/>
    </div></section>
    <ProductOptionGroups options={options} setOptions={setOptions}/>
    <section className="product-editor-section"><h3>Foto</h3><ImagePickerField value={image} onChange={setImage} currentUrl={product?.imageUrl} disabled={saving}/></section>
    {error&&<FeedbackMessage>{error}</FeedbackMessage>}<DialogActions><button type="button" className="button ghost" disabled={saving} onClick={onClose}>Cancelar</button><button type="submit" className="button primary" disabled={saving}>{saving?'Salvando…':product?'Salvar alterações':'Cadastrar produto'}</button></DialogActions>
  </ModalCard></ModalOverlay>;
}
