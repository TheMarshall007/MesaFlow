# Paridade da landing ilustrada

## Comparação de implementação

| Área | Legado | React | Resultado |
|---|---|---|---|
| Cenas e elenco | `public/landing/narrative-story.js` usa `getLandingScenes`, `characterAsset`, `character-cast.js` e `art-style.js`. | `LandingStory` usa `getLandingScenes`, `characterAsset`, o mesmo resolvedor de elenco e `LANDING_ART_STYLE`. | Mesmas cenas, variantes do elenco, estilo de arte e ativos de QR. As cenas verificadas são recepção, QR, modalidades, catálogo, pedido, atendimento, cozinha, acompanhamento e encerramento. |
| Camadas e posição | `narrative-section.js` renderiza camadas, objetos da mesa, baseline e passantes. | `StoryArt` renderiza as mesmas camadas, objetos, baseline, estados de falha e passantes. | Contrato visual compartilhado. Os erros de imagem removem a camada com falha. |
| Movimento | `enhanceLandingStory` usa GSAP para entrada, parallax, revelação e fases do atendimento; em movimento reduzido não inicia animações automáticas. | `LandingStory` usa GSAP para entrada e parallax; `ServiceDemo` controla fases, progresso, visibilidade e movimento reduzido. | A preferência reduzida evita movimento automático e o CTA do catálogo usa rolagem instantânea. O teste direcionado cobre a preferência e a navegação. |
| Cena de atendimento | `renderNarrativeSection` coloca texto e controle à esquerda e a arte em uma coluna separada. | A tentativa anterior aninhava controle e arte em `story-copy`, limitando a largura da ilustração. | Corrigido: a demonstração e arte são irmãs no grid; a arte ocupa a coluna visual e mantém a revelação. O botão também voltou a descrever seu status por `aria-describedby`. |
| Telefones | `smartphone-demo.js` monta prévia do cardápio, pedido e acompanhamento. | `StoryPhone` representa os mesmos três estados com categoria, detalhes, seleção e confirmação local. | Três demonstrações presentes; as ações da prévia permanecem locais e não enviam pedidos. |
| Catálogo e QR | `landing.js` rola até o catálogo e despacha o evento de leitor QR; catálogo filtra itens e abre detalhes. | `LandingStory` filtra catálogo, abre detalhes, rola para a seção e encaminha o CTA ao `QrScannerDialog`. | Interações verificadas no teste React direcionado, incluindo categoria, detalhes, CTA QR e dialog. |
| Estilos desktop/móvel | `public/landing/landing.css` contém cenas, camadas, telefones, catálogo e breakpoints em 980/700 px; `public/styles.css` fornece os estilos base. | `client/src/main.jsx` importa ambos os arquivos públicos e `client/src/styles/customer/landing.css`; esta última recebe a regra para preservar a composição de atendimento. | A implementação compartilha a folha de landing legada. A regra nova replica o grid de duas colunas da cena de atendimento e mantém o fluxo empilhado do breakpoint móvel. |

## Evidências executadas

- `node --test test/features/react-landing-page.test.mjs` — 2 testes passaram.
- O teste da landing verificou a presença das cenas e três telefones, fluxo de filtro/detalhe do catálogo, abertura do QR e reinício da demonstração. Também verifica que a arte de atendimento é irmã de `story-copy` e recebe `data-story-reveal`.
- `test/features/parity-visual-regressions.test.mjs` protege a regra desktop de duas colunas da cena de atendimento e o empilhamento/largura herdados no breakpoint móvel.
- O teste com `prefers-reduced-motion: reduce` verificou que clicar em “Conheça o cardápio” usa `scrollIntoView({behavior: 'auto', block: 'start'})` e que a demonstração não inicia ciclo automático.

## Capturas desktop e móvel

Não foram registradas capturas visuais nesta execução. O inventário de Computer Use informou que o host de navegador estava indisponível; a tentativa de inspecionar a janela Chrome aberta foi negada. Assim, não atribuo comparação visual de pixels aos viewports desktop ou móvel. A comparação acima foi feita por inspeção de componentes, dados de cena, CSS e testes DOM. Os breakpoints continuam cobertos por inspeção estática, sem captura de 1440×900 ou 390×844.

## MESA-050 ? Composição das modalidades

**Falha reproduzida no QA-01:** `.story-modes` estava aninhado em `.story-copy`, embora a regra compartilhada com o legado lhe atribua a segunda coluna do grid externo. Por isso À la carte e Festival apareciam abaixo do texto à esquerda e a coluna direita ficava vazia.

Ajuste: cartões são irmãos de `.story-copy`; título e descrição continuam na primeira coluna. A regra desktop herdada do legado posiciona `.story-modes` na coluna direita, e a regra explícita de `client/src/styles/customer/landing.css` mantém esse posicionamento. Até 700 px, a grade da seção vira coluna única e os cartões retornam ao fluxo abaixo do texto em largura integral. Imagens e títulos vêm dos mesmos dados legados.

**Molduras das prévias:** o QA registra moldura de telefone visível no React para pedido e acompanhamento e ausência dela na captura legada. A moldura é mantida: ela faz parte do componente `StoryPhone` e da demonstração interativa, enquanto o legado também monta a prévia em `smartphone-demo.js`; as capturas não provam que a moldura deva ser removida. A decisão é preservar a implementação existente até comparação visual equivalente desses estados.

Validação desta demanda: o teste direcionado React cobre a estrutura externa dos cartões, títulos e URLs das imagens. O CSS herdado e o override específico foram inspecionados para desktop e breakpoint móvel. Capturas 1440×900 e 390×844 não estão disponíveis neste checkout; portanto, validação visual de pixels permanece pendente e não é relatada como aprovada. O teste existente de movimento reduzido continua falhando: recebe `{behavior: 'smooth'}` em vez de `{behavior: 'auto'}`; essa falha foi reproduzida antes da alteração MESA-050 e não é causada pela composição dos cartões.
