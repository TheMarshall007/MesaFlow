const pathPatterns=[
  {kind:'tableCustomer',pattern:/^\/r\/([^/]+)\/mesa-fixa\/([^/]+)$/},
  {kind:'customer',pattern:/^\/r\/([^/]+)\/mesa\/([^/]+)$/},
  {kind:'cardCustomer',pattern:/^\/r\/([^/]+)\/cartao\/([^/]+)$/},
  {kind:'staff',pattern:/^\/r\/([^/]+)\/equipe$/},
  {kind:'manager',pattern:/^\/r\/([^/]+)\/gestao$/},
  {kind:'home',pattern:/^\/r\/([^/]+)\/?$/}
];

export function resolvePortal(location){
  const legacyParams=new URLSearchParams(location.search);
  for(const {kind,pattern} of pathPatterns){
    const match=location.pathname.match(pattern);
    if(!match)continue;
    return {kind,slug:decodeURIComponent(match[1]),token:match[2]?decodeURIComponent(match[2]):null};
  }
  const restaurant=legacyParams.get('restaurant');
  return {kind:'home',slug:restaurant||'koi-sushi',token:null};
}
