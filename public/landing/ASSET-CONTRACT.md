# Contrato de assets da landing MesaFlow

## Pasta de origem

Os PNGs originais ficam na pasta `assets/` na raiz de `MesaFlow-App`. Os nomes são mantidos exatamente como fornecidos. O servidor publica as cópias WebP otimizadas em `public/images/landing/`.

| Papel | Arquivo original | Proporção de origem |
| --- | --- | ---: |
| Cliente recebido à mesa | `scene-01-welcome-customer-seated-facing-left.png` | 1,09:1 |
| Garçom se aproximando | `scene-01-welcome-waiter-facing-right.png` | 0,67:1 |
| Cliente escaneando | `scene-02-qr-scan-customer-seated-facing-left.png` | 1,09:1 |
| Suporte de QR para mesa | `scene-02-qr-scan-table-card.png` | 1,09:1 |
| Cliente consultando o celular | `scene-03-menu-customer-browsing-facing-left.png` | 1,09:1 |
| Garçom com bandeja | `scene-04-call-waiter-carrying-tray.png` | 0,67:1 |
| Cliente sinalizando atendimento | `scene-04-call-waiter-customer-raised-hand.png` | 1,09:1 |
| Sushiman preparando temaki | `scene-05-kitchen-sushi-chef-preparing-temaki.png` | 0,67:1 |
| Cliente comendo sushi | `scene-07-enjoy-customer-eating-sushi.png` | 1,09:1 |

As imagens têm transparência. O navegador preserva suas proporções com `object-fit: contain`. Algumas artes já incluem mesa, cadeira ou celular como parte da ilustração. O frontend posiciona cada arquivo em uma camada independente; não há cenário desenhado nem personagem em HTML ou CSS.

## Modo de QR

O manifesto usa o QR da mesa quando a configuração é `table`. Com `cards`, a composição mostra o cliente sem o suporte de mesa e o texto orienta o uso do QR entregue pela equipe. O pacote recebido não inclui uma ilustração distinta de cartão físico; adicione a variante quando estiver disponível para mostrar esse modo com a arte específica.

## Entrega e desempenho

As imagens hero carregam com prioridade. As demais são `lazy`. A ausência ou falha de uma imagem remove apenas a respectiva camada; a narrativa textual e o restante da composição continuam disponíveis. Para atualizar PNGs originais, substitua-os em `assets/` e gere novamente as cópias WebP com `node scripts/prepare-landing-assets.mjs`.
