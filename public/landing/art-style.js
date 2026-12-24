// Troque apenas esta constante para mudar o estilo usado pela landing em produção.
export const LANDING_ART_STYLE='stylized-3d';

export const landingArtStyles={
  'stylized-3d':{
    directory:'stylized-3d',
    sceneScale:{customer:1,waiter:1.1,chef:1.02}
  },
  'semi-realistic':{
    directory:'semi-realistic',
    sceneScale:{customer:1,waiter:1,chef:1}
  }
};

export function resolveLandingArtStyle(style=LANDING_ART_STYLE){
  return landingArtStyles[style]?style:LANDING_ART_STYLE;
}
