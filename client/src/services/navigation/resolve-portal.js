const pathPatterns=[
  {kind:'tableCustomer',pattern:/^\/r\/([^/]+)\/mesa-fixa\/([^/]+)$/},
  {kind:'customer',pattern:/^\/r\/([^/]+)\/mesa\/([^/]+)$/},
  {kind:'cardCustomer',pattern:/^\/r\/([^/]+)\/cartao\/([^/]+)$/},
  {kind:'staff',pattern:/^\/r\/([^/]+)\/equipe$/},
  {kind:'manager',pattern:/^\/r\/([^/]+)\/gestao$/},
  {kind:'home',pattern:/^\/r\/([^/]+)\/?$/}
];

function decodePathPart(value){
  try{return decodeURIComponent(value);}catch{return value;}
}

export function resolvePortal(location){
  const legacyParams=new URLSearchParams(location.search);
  let pathRoute=null;
  for(const {kind,pattern} of pathPatterns){
    const match=location.pathname.match(pattern);
    if(!match)continue;
    pathRoute={kind,slug:decodePathPart(match[1]),token:match[2]?decodePathPart(match[2]):null};
    break;
  }

  const slug=pathRoute?.slug||legacyParams.get('restaurant')||'koi-sushi';
  const invite=legacyParams.get('invite');
  if(invite)return {kind:'invite',slug,token:invite};
  if(pathRoute&&['tableCustomer','cardCustomer','customer'].includes(pathRoute.kind))return pathRoute;

  // Older links used /?restaurant=...&tab=... to open a customer tab.
  const legacyTab=legacyParams.get('tab');
  if(legacyTab)return {kind:'customer',slug,token:legacyTab};
  if(pathRoute)return pathRoute;
  return {kind:'home',slug,token:null};
}
