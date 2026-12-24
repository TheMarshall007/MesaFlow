# Catálogo de personagens da landing MesaFlow

## Origem e estilos

Os PNGs de personagens ficam em `assets/stylized-3d/` e `assets/semi-realistic/`. O cartão de QR compartilhado fica em `assets/shared/`. Os WebP otimizados são gerados em `public/images/landing/{estilo}/` e `public/images/landing/shared/` pelo comando `node scripts/prepare-landing-assets.mjs`.

O estilo padrão é definido uma única vez por `LANDING_ART_STYLE` em `art-style.js`, atualmente `stylized-3d`. `semi-realistic` permanece disponível para alternância e comparação. Escalas por papel também ficam nesse arquivo e não alteram a composição da outra direção artística.

Os arquivos sem sufixo são `v01`; os arquivos com `-v02` são `v02`.

| Papel | Ações | Exemplos de origem |
| --- | --- | --- |
| Cliente | `welcome`, `qrScan`, `browsing`, `callWaiter`, `enjoy` | `scene-01-welcome-customer-seated-facing-left[-v02].png` e equivalentes de QR, menu, chamado e refeição |
| Atendimento | `welcome`, `carryingTray` | `scene-01-welcome-waiter-facing-right[-v02].png`, `scene-04-call-waiter-carrying-tray[-v02].png` |
| Cozinha | `preparing` | `scene-05-kitchen-sushi-chef-preparing-temaki[-v02].png` |
| Compartilhado | `qrTableCard` | `assets/shared/scene-02-qr-scan-table-card.png` |

## Elenco e carregamento

`character-assets.js` monta catálogos separados por estilo a partir dos nomes de arquivo e guarda proporção, limites alfa e escala por asset. Uma variante só é elegível se tiver todas as ações obrigatórias do papel. O sorteio mantém as oito combinações de cliente, atendimento e cozinha, e o pré-carregamento verifica todas as poses antes da renderização. Se um asset falhar, o fallback troca a variante inteira daquele papel, dentro do mesmo estilo.

O estilo é resolvido uma vez antes de montar o storytelling e é passado ao sorteio e a todas as cenas. Nenhuma cena troca de estilo no meio da visita. O elenco resolvido permanece no `sessionStorage` por restaurante.

## Composição e responsividade

Cada cena usa `story-art` como sistema de coordenadas. `story-slot` posiciona e escala o papel; `story-motion` recebe as entradas GSAP; `story-scale` aplica ajustes do asset; `story-parallax` recebe o deslocamento sutil de rolagem. Os limites alfa alinham personagens e bases de móveis. Os seletores por cena mantêm o chef dentro da seção, equilibram o smartphone com a ilustração e empilham as composições em telas estreitas.

Na recepção, atendimento fica à esquerda e cliente à direita, com bases alinhadas. Na cena de atendimento, o cliente permanece fixo enquanto as duas pessoas com bandeja atravessam a composição; a demonstração local alterna problema, pedido e chegada. O QR de mesa fica ancorado à imagem do cliente e é o mesmo nos dois estilos.

O storytelling, GSAP, demonstrações do smartphone, menu real e integrações existentes são compartilhados pelos estilos. Com `prefers-reduced-motion`, as cenas continuam visíveis sem movimento.
