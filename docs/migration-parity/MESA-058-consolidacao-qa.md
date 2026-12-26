# MESA-058 — Comparação autenticada e consolidação de QA

## Referência e método

Referência principal: **Limitações da auditoria**, em `10 - Projetos/MesaFlow/00 - Contexto/QA MesaFlow 2026-12-26 auditoria visual.md`. O relatório original é `C:/Projetos/MesaFlow/MesaFlow-QA/docs/migration-parity/QA-MesaFlow-20261226.md`. A auditoria informa revisão `3a48a8a` (MESA-045 a MESA-049), comparação histórica desejada com `public/` do commit `1554152`, SQLite temporário, Chrome headless e viewports 1440×900 e 390×844.

O comparador `qa-browser-parity.mjs` mantém os processos locais, SQLite temporário e mesma API para React e legado. As rotas públicas e a tela de login podem ser capturadas lado a lado. Para telas autenticadas, aplica gerente / PIN 1234 nas duas versões. O legado é somente leitura: não houve alteração nos arquivos legados. Sem sessão autenticada confirmada, o runner registra `equipe-login-falha` e não trata as telas subsequentes como equivalentes.

## Resultado e evidências

O runner existente não encontrou em `docs/migration-parity/evidence/` capturas entregues neste checkout. Capturas geradas por execução local ficam em `evidence/MESA-048/`, com viewport, versão e estado no nome; são evidências disponíveis para inspeção, não aprovação automática de paridade. A captura de falha de login é distinta de uma aba indisponível (`unavailable`).

A auditoria anterior reproduziu no login gerente legado o erro `orderRows is not a function`, bloqueando a navegação pelas abas autenticadas. Isso é uma falha reproduzida e registrada na auditoria. Não afirmo que uma nova execução reproduziu o mesmo erro: esta consolidação não tem capturas de navegador anexadas no checkout. Portanto, estados autenticados equivalentes não foram comprovados.

Os testes de contrato verificam o método do runner e os fluxos React com API/SQLite temporários. Eles não substituem inspeção visual. Nenhuma mudança funcional em React foi necessária para esta consolidação documental e de QA.

## Limites e pendências

- **Referência histórica:** fornecer ao runner uma exportação somente leitura de `public/` do commit `1554152` via `MESAFLOW_LEGACY_PUBLIC`; sem isso, o legado servido pode ser o `public/` atual e não certifica a referência histórica.
- **Login legado e áreas autenticadas:** repetir a captura; registrar resultado efetivo do login. Se falhar, manter falha e erro visíveis e não declarar equivalência de mesas, pedidos, chamados, cardápio, promoções, equipe ou configurações.
- **Câmera:** permissão, captura e estados de erro não foram exercitados.
- **Upload:** arquivo real, validação, persistência e recarga não foram exercitados.
- **Estados temporais e integrados:** animações, SSE e jornadas persistidas ponta a ponta permanecem sem comparação visual autenticada.

## Passos e validação

1. Executar `node docs/migration-parity/qa-browser-parity.mjs` com Chrome/Edge acessível; para referência histórica, definir `MESAFLOW_LEGACY_PUBLIC` para a exportação correta.
2. Conferir capturas pareadas no mesmo viewport e estado; separar login não autenticado de falha de ação de aba.
3. Executar `node --test --test-concurrency=1 test/features/qa-final-parity.test.mjs` e `npm run build`.

Neste checkout, as capturas não estão disponíveis para comparar visualmente. Testes e build serão registrados pelo resultado da execução desta tarefa. **Paridade autenticada não aprovada; aguardando aceite humano e validação das pendências.**

Executor: Codex. Commit: não realizado, conforme instrução.

