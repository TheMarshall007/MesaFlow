export async function requestJson(path,options={}){
  const headers={...(options.headers||{})};
  if(!(options.body instanceof FormData)&&!headers['content-type'])headers['content-type']='application/json';
  const response=await fetch(path,{...options,headers});
  const data=response.status===204?null:await response.json().catch(()=>({error:'Resposta inválida'}));
  if(!response.ok){const error=new Error(data?.error||`Erro ${response.status}`);error.status=response.status;error.data=data;throw error;}
  return data;
}
