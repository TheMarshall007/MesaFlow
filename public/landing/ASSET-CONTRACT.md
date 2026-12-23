# Assets da narrativa 2.5D

Coloque os nove arquivos WebP em `public/images/landing/`, com estes nomes exatos:

| Cena | Arquivo | Proporção inicial |
| --- | --- | ---: |
| Hero / ambiente | `hero-restaurant.webp` | 8:5 |
| 01 / recepção | `scene-01-welcome.webp` | 5:4 |
| 02 / QR fixo na mesa | `scene-02-qr-table.webp` | 5:4 |
| 02 / cartão físico | `scene-02-qr-card.webp` | 5:4 |
| 03 / cardápio | `scene-03-menu.webp` | 5:4 |
| 04 / pedido | `scene-04-order.webp` | 5:4 |
| 05 / cozinha | `scene-05-kitchen.webp` | 5:4 |
| 06 / entrega | `scene-06-delivery.webp` | 5:4 |
| 07 / experiência | `scene-07-enjoy.webp` | 5:4 |

As proporções são valores iniciais do manifesto e podem ser atualizadas com a arte aprovada. Exportar em WebP com transparência, sem borda desenhada na imagem. O navegador preserva a proporção e usa `contain`; não esticar a arte para preencher uma caixa.

Os três personagens oficiais (garçom, cliente e sushiman) devem manter identidade, escala, materiais e iluminação coerentes em todas as cenas. Os personagens não são desenhados no frontend. Cada cena é uma composição estática exportada externamente; o cliente pode reaparecer em mais de uma composição.

O hero carrega com prioridade. Ilustrações abaixo da dobra usam carregamento lazy. Enquanto o arquivo está ausente, `?landingDebug=1` mostra um placeholder abstrato com a cena identificada. Fora do modo de desenvolvimento, uma ilustração indisponível é removida e o texto reflui sem deixar um espaço de imagem vazio.

O manifesto e a escolha de variante ficam em `public/landing/scene-assets.js`. A cena 02 seleciona mesa ou cartão conforme a configuração existente do restaurante. As demais cenas não dependem desse modo.
