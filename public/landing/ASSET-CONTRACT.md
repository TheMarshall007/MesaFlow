# Contrato de composição 2.5D

## Originais e arquivos publicados

Os PNGs de origem ficam em `assets/` na raiz de `MesaFlow-App`; as versões WebP otimizadas são publicadas em `public/images/landing/`. Para regenerar os WebP após trocar uma origem, rode `node scripts/prepare-landing-assets.mjs`.

| Cena | PNG de origem | Dimensões | Área visível aproximada no PNG |
| --- | --- | ---: | ---: |
| Cliente recebido à mesa | `scene-01-welcome-customer-seated-facing-left.png` | 1312 × 1199 | x 5,5–94,1%; y 1,1–98,3% |
| Garçom se aproximando | `scene-01-welcome-waiter-facing-right.png` | 1024 × 1536 | x 15,3–87,7%; y 0,7–99,3% |
| Cliente escaneando | `scene-02-qr-scan-customer-seated-facing-left.png` | 1312 × 1199 | x 5,3–94,1%; y 1,1–98,3% |
| Suporte de QR para mesa | `scene-02-qr-scan-table-card.png` | 1312 × 1199 | x 17,3–82,9%; y 9,3–89,7% |
| Cliente consultando o celular | `scene-03-menu-customer-browsing-facing-left.png` | 1312 × 1199 | x 4,0–96,7%; y 1,5–99,1% |
| Garçom com bebidas | `scene-04-call-waiter-carrying-tray.png` | 1024 × 1536 | x 6,5–87,3%; y 0,7–99,1% |
| Cliente sinalizando atendimento | `scene-04-call-waiter-customer-raised-hand.png` | 1312 × 1199 | x 5,4–94,7%; y 0,8–99,1% |
| Sushiman preparando temaki | `scene-05-kitchen-sushi-chef-preparing-temaki.png` | 1024 × 1536 | x 11,3–93,6%; y 1,0–99,4% |
| Cliente comendo sushi | `scene-07-enjoy-customer-eating-sushi.png` | 1312 × 1199 | x 5,3–94,4%; y 0,8–98,5% |

Os limites são obtidos pelos pixels alfa e arredondados para porcentagens. O CSS preserva o canvas e a proporção de cada arquivo com `object-fit: contain`. Nas composições de recepção e atendimento, o garçom ocupa 100% da altura do grupo e o cliente sentado 77%; considerando os pixels visíveis, o garçom fica aproximadamente 32% mais alto. Os dois slots usam a mesma linha de base, corrigida pela margem transparente inferior de cada PNG.

## Coordenadas e animação

Cada cena tem seu próprio `story-art` como sistema de coordenadas. `story-slot` controla posição, escala e profundidade. A caixa interna `story-motion` recebe a entrada do GSAP e a caixa `story-parallax` recebe somente o deslocamento sutil de rolagem. Assim, animação não sobrescreve as coordenadas de composição.

Na recepção, o garçom fica à esquerda, virado para a direita; a mesa e o cliente sentado ficam ao centro/direita, com o cliente virado para o garçom. No atendimento, o garçom carregando bebidas permanece à esquerda do cliente que levantou a mão. Os assets não são espelhados.

O suporte de QR é filho do slot do cliente na cena `qr-code`, então `left`, `top` e escala são relativos à imagem do cliente. A base fica sobre a área do tampo da mesa. No modo `cards`, o suporte de mesa não é mostrado; o texto orienta o cartão entregue pela equipe.

## Story e ações

A sequência é: recepção, QR, escolha entre à la carte/festival, exploração do cardápio, pedido, solicitação de atendimento, acompanhamento/comanda e refeição. A seção de entrega foi removida porque poderia sugerir que itens do festival são levados à mesa. O festival é descrito como consumo à vontade do buffet, com itens adicionais solicitados pelo aplicativo conforme a oferta da casa.

A demonstração de solicitação reutiliza o estilo do controle de atendimento e apenas altera texto local. Não envia chamado. O smartphone e o catálogo público compartilham os cards de produto; categorias e detalhes são consultivos, sem operações de comanda.

## Responsividade e falhas de asset

As cenas reduzem para fluxo vertical no mobile. Assets e textos não dependem de GSAP para ficar visíveis; o conteúdo permanece após a animação e respeita `prefers-reduced-motion`. Imagens abaixo da dobra usam carregamento lazy. Em caso de falha, somente a camada afetada é removida e o espaço da ilustração colapsa quando nenhuma camada restar.

Foi fornecido um suporte de QR de mesa, mas não uma ilustração separada do cartão físico. O modo `cards` usa a imagem do cliente escaneando e orientação textual até que essa variante seja entregue.
