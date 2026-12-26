export function applyBrandTheme(color){
  if(!color||!/^#[\da-f]{6}$/i.test(color))return;
  const rgb=color.slice(1).match(/../g).map(value=>parseInt(value,16));
  const deep='#'+rgb.map(value=>Math.round(value*.62).toString(16).padStart(2,'0')).join('');
  document.documentElement.style.setProperty('--gold',color);
  document.documentElement.style.setProperty('--gold-deep',deep);
}
