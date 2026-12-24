# Catálogo de personagens da landing MesaFlow

## Origem e publicação

Os PNGs originais ficam em `assets/` na raiz de `MesaFlow-App`. Os WebP otimizados ficam em `public/images/landing/`. Gere ou atualize as cópias com `node scripts/prepare-landing-assets.mjs`.

Os arquivos sem sufixo são `v01`; os arquivos com `-v02` são `v02`.

| Papel | Ações | Exemplos de origem |
| --- | --- | --- |
| Cliente | `welcome`, `qrScan`, `browsing`, `callWaiter`, `enjoy` | `scene-01-welcome-customer-seated-facing-left[-v02].png` e arquivos equivalentes de QR, menu, chamado e refeição |
| Atendimento | `welcome`, `carryingTray` | `scene-01-welcome-waiter-facing-right[-v02].png`, `scene-04-call-waiter-carrying-tray[-v02].png` |
| Cozinha | `preparing` | `scene-05-kitchen-sushi-chef-preparing-temaki[-v02].png` |
| Compartilhado | `qrTableCard` | `scene-02-qr-scan-table-card.png` |

Os PNGs têm dimensões iguais entre variantes do mesmo papel/ação, mas diferenças pequenas na área alfa visível. O manifesto guarda os limites normalizados da silhueta. A posição corrige a linha de base pela margem transparente, e cada asset pode definir escala própria sem duplicar as cenas.

## Configuração e sorteio

`character-assets.js` centraliza papel, variante, ação, caminho, proporção, área visível e escala. Uma variante só é elegível se tiver todas as ações obrigatórias daquele papel. Para cadastrar `v03`, adicione seus assets nessa tabela; o catálogo e o sorteio descobrem a variante completa automaticamente.

`character-cast.js` enumera as combinações completas e sorteia uma variante independente para cliente, atendimento e cozinha. Com as duas variantes atuais por papel, são oito combinações. A chave anterior é registrada em `sessionStorage` por slug de restaurante; a combinação exata anterior é excluída do sorteio seguinte quando existe alternativa.

O cast é resolvido uma vez em `mountLanding`, antes de renderizar o storytelling e inicializar GSAP/ScrollTrigger. Redimensionamento, scroll e refresh de ScrollTrigger não selecionam personagens novamente. Gerência não participa porque não há cena administrativa.

Antes da renderização, são carregadas as ações da variante escolhida. Se alguma falhar, a função tenta outra variante completa daquele papel. O fallback troca o conjunto inteiro do papel, nunca uma pose isolada; as variantes que não foram escolhidas não são solicitadas pelo navegador.

## Composição e animação

Cada cena usa um `story-art` como sistema de coordenadas. `story-slot` posiciona e escala o papel; `story-motion` recebe as entradas GSAP; `story-scale` aplica ajuste próprio do asset; `story-parallax` recebe somente o deslocamento sutil de rolagem. Essa separação mantém a composição estável durante e depois das animações. Não há espelhamento dos personagens.

Na recepção, o garçom/garçonete fica à esquerda e cliente à direita; os dois compartilham a linha de base. Na cena de atendimento, a pessoa do atendimento com bandeja passa à esquerda do cliente. O QR de mesa fica ancorado no slot da imagem de QR scan do cliente. Smartphone, catálogo, textos e QR continuam compartilhados entre variantes.

## Limitações conhecidas

Não há uma variante de cartão físico diferente do suporte de QR de mesa, nem personagem de gerência presente em uma cena da landing. No modo `cards`, permanece a orientação textual e a placa de mesa fica oculta. A gerência não é incluída no sorteio.

## Movimento reduzido e responsividade

Assets e copy ficam visíveis sem GSAP. A landing respeita `prefers-reduced-motion`, mantém scroll nativo e empilha as composições em telas estreitas. As falhas de todas as variantes de um papel removem somente esse papel; o restante da narrativa permanece disponível.
