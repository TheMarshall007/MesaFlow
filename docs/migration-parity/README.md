# Auditoria de paridade: legado e React

## Escopo e método

Referências: legado em `public/` no commit `1554152e62a2b947ebb996e75dbf8565ae00fd8f`, `public/` atual, e implementação React em `client/src/`. A busca do commit foi verificada localmente. A matriz registra comportamento sustentado por código; “não comparado visualmente” significa que não houve observação em navegador.

Os caminhos de rota abaixo são abertos no mesmo restaurante demo (`koi-sushi`). As referências de legado apontam para `public/app.js` do commit informado e, quando indicada, para o HTML/CSS em `public/`. Como esses arquivos são estáticos, os testes de fluxo completos dependem do backend.

## Matriz de rotas, estados e interações

| Rota / área | Legado: rota, estado e interação | React: rota, estado e interação | Diferença comprovada / evidência |
|---|---|---|---|
| `/r/:slug` (landing) | `showStart()` monta `public/landing/landing.js`, carrega a apresentação e abre o scanner pelo CTA QR. | `RestaurantLandingPage` carrega `/api/public/:slug/landing`, monta `LandingStory` e `QrScannerDialog`. | Mesmo recurso/API, duas implementações de apresentação. Paridade visual e de estados de erro/câmera ainda não verificada. Legado: `public/app.js` linhas 83–86; React: `client/src/pages/customer/RestaurantLandingPage.jsx` linhas 6–13. |
| `/r/:slug/mesa/:token` (cliente) | Busca estado da comanda, renderiza produtos/carrinho; permite estimar e enviar pedido, pedir atendimento e atualizar pedidos/chamado via SSE/polling. | `CustomerOrderingPage` busca comanda, calcula orçamento, envia pedido e chamado, escuta eventos SSE. | Interações equivalentes previstas por código; correspondência visual, validações de erro e todos os estados do carrinho não foram exercitados lado a lado. Legado: `public/app.js` linhas 99, 154–155, 240–241, 285–293 e `public/features/menu/customer-ordering.js`; React: `client/src/pages/customer/CustomerOrderingPage.jsx` linhas 14–32, 78–95, 104–138. |
| `/r/:slug/mesa-fixa/:token` (QR de mesa) | Resolve token de mesa na API, troca URL para `/mesa/:customerToken` e abre a comanda. | `QrEntryPage` resolve o token e troca a URL para a rota de cliente. | Fluxo correspondente no código; estados de token inválido, mesa sem comanda/seleção e URL final precisam de comparação visual e de interação. Legado: `public/app.js` linha 100; React: `client/src/pages/customer/QrEntryPage.jsx` linhas 10–36. |
| `/r/:slug/cartao/:token` (QR de cartão) | Busca cartão; informa se não atribuído, ou troca para `/mesa/:customerToken`. | `QrEntryPage` trata entrada de cartão e entrega os estados retornados pela API. | Código React usa um componente de entrada comum; texto e apresentação para cartão não atribuído podem divergir. Legado: `public/app.js` linha 153; React: `client/src/pages/customer/QrEntryPage.jsx` linhas 10–36. |
| `/r/:slug/equipe` (login/equipe) | Sem sessão, mostra diálogo de login; com sessão, carrega painel/área autorizada. | `StaffPortal` consulta estado, mostra login, cozinha ou dashboard conforme permissões. | **Alinhado por código:** perfis sem permissões de seção mantêm a visão geral, como no legado; cozinha sem `viewOpenTabs` entra na fila. Ver `resolveStaffScreen` e `test/features/team-shell-parity.test.mjs`. A apresentação lado a lado de login e sessões ainda não foi capturada. |
| `/r/:slug/gestao` (gestão) | Exige `manageTeam`; sem ela apresenta “Esta área é exclusiva da gerência” e link para equipe. | Verifica `manageTeam`, mostra estado `denied` e link para equipe. | Regra de bloqueio equivalente em código; texto, navegação e sessão sem autenticação não foram comparados no navegador. Legado: `public/app.js` linhas 33, 155; React: `client/src/pages/team/StaffPortal.jsx` linhas 15, 31. |
| `/r/:slug/equipe?invite=…` (convite) | Consulta convite e mostra ativação de senha; ao aceitar, muda a sessão e navega por papel. | `StaffPortal` prioriza `inviteToken` e renderiza `InviteActivationPage`. | Fluxo equivalente em intenção; campos, erros de token, validações e destino após ativação aguardam exercício no browser. Legado: `public/app.js` linhas 281–282; React: `client/src/pages/team/StaffPortal.jsx` linhas 10, 26 e `client/src/pages/team/InviteActivationPage.jsx`. |
| `/r/:slug/equipe` (visão geral, mesas, pedidos, chamados, cardápio, promoções, equipe e configurações) | Renderiza abas filtradas por permissão; cozinha sem `viewOpenTabs` entra direto na fila. Ações cobrem mesas/comandas, pedidos, chamados, catálogo, promoções e gestão. | Dashboard compõe páginas equivalentes e filtra seções; cozinha sem `viewOpenTabs` também entra direto na fila. | O mapa de seções é semelhante por nomes/permissões; a disponibilidade por cada combinação, modais e pós-ação precisa ser comparada. Estado atual de gerente/garçom/cozinha/caixa não foi capturado visualmente. Legado: `public/app.js` linhas 173–180, `public/features/{tabs,service,menu,settings,team,kitchen}`; React: `client/src/pages/team/StaffDashboardPage.jsx` linhas 15–37 e páginas `client/src/pages/{tabs,service,menu,settings,team,kitchen}`. |
| Query legado `/?restaurant=:slug&tab=:code` | `public/app.js` usa `restaurant` e `tab` como fallback para selecionar restaurante e comanda. | `resolvePortal` usa `restaurant` como slug e `tab` como token quando não há uma entrada QR de mesa/cartão na rota. | **Alinhado por código:** o link antigo abre a comanda no React; entradas QR explícitas têm prioridade. Coberto por `test/features/react-portal.test.mjs` e `test/features/navigation-routes.test.mjs`. |

## Matriz de permissão, estado e interação

| Permissão / estado | Legado | React | Resultado da auditoria |
|---|---|---|---|
| `manageTeam` em `/gestao` | Estado negado se ausente. | Estado `denied` se ausente. | Regra de acesso alinhada no código. |
| `kitchenQueue` sem `viewOpenTabs` | Abre diretamente a fila da cozinha. | `StaffPortal` direciona à `KitchenQueuePage`. | Regra alinhada; estados vazios e mudanças de pedido não foram comparados visualmente. |
| `viewOpenTabs`, `openTabs`, `viewClosedTabs` | Mostra seção de mesas conforme regra de filtro e ações condicionadas. | Mostra seção de mesas com exceções para abrir/consultar histórico. | Confirmar matriz por cada combinação de permissões; o código sugere equivalência geral. |
| `viewOrders`, `advanceOrders`, `markOrdersServed`, `cancelOrders` | Controles da fila dependem de permissão e estado do pedido. | `KitchenQueuePage` e `StaffOrdersPage` condicionam ações por estado/permissão. | A matriz de transições e rótulos não foi executada no navegador. Evidência React: `client/src/pages/kitchen/KitchenQueuePage.jsx` linhas 19–25, 80–98; `client/src/pages/kitchen/StaffOrdersPage.jsx` linhas 15–22. |
| `manageProducts`, `managePromotions`, `manageSettings` | Abas e ações administrativas de catálogo, promoção e QR/configuração. | Páginas correspondentes e chamadas às mesmas APIs. | Paridade funcional não certificada para formulários, erro de validação, salvar/cancelar e upload. |
| Falha de sessão/API | Legado pode reapresentar login ou painel de erro com tentar de novo/reauth. | Portal usa login quando busca falha; dashboard exibe `role=alert` quando `useStaffState` retorna erro. | Conteúdo e recuperação diferem potencialmente; precisa provocar falha controlada e comparar. Evidência: `public/app.js` linha 155; `client/src/pages/team/StaffPortal.jsx` linhas 12–32 e `StaffDashboardPage.jsx` linhas 33–34. |

## Abrir as duas versões localmente

1. Terminal A, no diretório raiz do repositório: `node docs/migration-parity/compare-local.mjs`.
2. Terminal B: `npm.cmd run dev:react`.
3. Abra a mesma URL de rota nos dois endereços, por exemplo:
   - Legado: `http://127.0.0.1:4174/r/koi-sushi`
   - React: `http://127.0.0.1:5173/r/koi-sushi`
4. Para equipe, use `/r/koi-sushi/equipe`; as credenciais seed exibidas no HTML legado são `gerente`, `garcom` ou `cozinha`, PIN `1234`.
5. O script cria um diretório temporário com `mkdtemp`, aponta `MESAFLOW_DB` para `demo.sqlite` novo e deixa o servidor inicializar/semear o demo. O `public/` atual é servido em `4174`; apenas `/api/*` é encaminhado ao backend isolado em `4173`. O Vite encaminha APIs a esse mesmo backend. Encerrar o Terminal A com Ctrl+C remove o diretório temporário.

Esse modo não muda rotas nem configuração de produção: são processos locais, portas distintas e arquivos do workspace. A porta `4173` precisa estar livre. O servidor legado local é somente leitura de arquivos `public/`, com proxy de API para o backend demo.

### MESA-048: comparador local

Execute `node docs/migration-parity/qa-browser-parity.mjs` para subir legado, React e backend com SQLite temporário, controlar Chrome/Edge por DevTools e salvar pares em `docs/migration-parity/evidence/MESA-048/`. Inclui landing, QR inválido, cliente, login da equipe e áreas de operação/administração em 1440×900 e 390×844, com scroll no topo e dados demo no mesmo SQLite temporário.

Defina `MESAFLOW_LEGACY_PUBLIC` para uma exportação somente leitura do `public/` do commit `1554152`; sem ela, o runner compara com o `public/` atual e declara essa limitação. O runner não consulta nem altera Git. `CHROME_PATH` e `EDGE_PATH` selecionam instalações fora dos caminhos padrão. Sem DevTools acessível, ele registra `BLOQUEADO` e não aprova paridade. O erro legado conhecido `orderRows is not a function` impede validar os painéis administrativos autenticados; câmera e upload real não são exercitados.

## Capturas e bloqueios

| Item | Estado |
|---|---|
| Desktop 1440×900 | Pendente: o inventário do Computer Use retornou `browsers: []` e erro “browser access host is unavailable”. Não há captura feita. |
| Móvel 390×844 | Pendente pelo mesmo bloqueio; não houve viewport móvel disponível para controle. |
| Login, sessão e permissões lado a lado | Pendente de navegador; a matriz de código acima não substitui exercício visual. |
| Rotas QR com tokens válidos/expirados, chamadas/pedidos em tempo real e upload | Pendente de execução comparativa em browser; depende de navegador e cenários controlados. |
| Comparação real de paridade dos estados vazios/loading/erro | Parcial por inspeção do código; não foram capturados em UI. |

## Revisão final desta tarefa

As divergências de query `tab` e fallback de visão geral que constavam como abertas na primeira tabela foram conferidas contra o código atual e os testes: ambas já estavam corrigidas e cobertas. A cena de atendimento da landing também já mantém texto/controle e arte em colunas irmãs no desktop, com empilhamento herdado do breakpoint móvel; `react-landing-page.test.mjs` cobre a estrutura e o fluxo. Foi acrescentado um teste de regressão específico para proteger o grid da cena de atendimento e o comportamento responsivo declarado pelo CSS.

Não foi possível fazer a comparação visual em navegador nesta revisão. O inventário atual de Computer Use retornou `browsers: []` e `Browsers: Error: The browser access host is unavailable`. Portanto, tipografia, cores, espaçamento, imagens, modais, rolagem e estados interativos não foram validados por capturas lado a lado em 1440×900 ou 390×844. A matriz acima e `landing.md` distinguem inspeção de código/testes de comparação visual observada. Permanecem sem comparação visual: landing e câmera/erros, fluxo de cliente/carrinho, entradas QR, login/convites/permissões, telas e modais operacionais, estados de loading/vazio/erro e transições ao vivo. Não há evidência de pixel parity para essas áreas.

## Correção da tentativa anterior e teste

O servidor estático anterior não encaminhava `/api/*`, portanto a aplicação do legado local não podia compartilhar o backend/banco demo. `compare-local.mjs` agora delega essas requisições ao backend isolado e mantém a origem/rota/método/corpo da API; no encerramento, aguarda os servidores fecharem antes de remover o banco temporário. O teste `test/features/migration-parity-local.test.mjs` exercita proxy POST e valida método, caminho, corpo e status de resposta.

Verificações feitas: teste direcionado do proxy passou (1/1); com ambos os servidores locais ativos, a landing pública via legado e via proxy React retornou `Koi Sushi`, e as rotas React de landing/equipe retornaram HTTP 200. `npm run build` não pôde concluir: Vite recebeu `EPERM` ao escrever `C:\Projetos\MesaFlow\MesaFlow-App\node_modules\.vite-temp\vite.config.js.timestamp-…` fora da raiz gravável do workspace. O servidor de desenvolvimento iniciou com `--configLoader runner` para validar rotas/API, e foi encerrado depois da verificação.
