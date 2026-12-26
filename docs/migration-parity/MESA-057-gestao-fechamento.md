# MESA-057 — Gestão e fechamento

## Ambiente e passos reproduzidos

- Teste Node com concorrência 1 iniciou o servidor sobre um SQLite novo e temporário (`MESAFLOW_DB`); os dados da demonstração não foram usados nem alterados.
- Gerente autenticou e vinculou uma sessão de garçom de teste. O garçom abriu comanda e enviou pedido de duas unidades de um produto disponível.
- O garçom tentou resolver o pedido no fechamento e fechar a comanda. Ambas as ações retornaram 403 e o pedido permaneceu `new`.
- Gerente marcou o pedido como entregue com observação, confirmou o fechamento e consultou novamente o banco. A comanda estava `closed`, o pedido `served`, a observação constava no histórico e o total persistido correspondia a duas unidades.

## Resultado observado

Passou: revisão de pendência, bloqueios por perfil, confirmação, histórico e total após nova consulta. Não foi reproduzida falha funcional nesse fluxo; nenhuma correção de React foi necessária.

O teste usa API e SQLite isolado. Não é uma captura nem uma validação visual autenticada no navegador. Não foram geradas capturas nesta execução. Os testes existentes `react-team-management-parity`, `react-promotions` e `settings-react-parity` cobrem payloads e interações dos formulários React; esta demanda não os eleva a evidência de persistência integrada de equipe, promoções e configurações com recarga. Essa parte permanece pendente de jornada autenticada integrada.

## Validação

`node --test --test-concurrency=1 test/features/qa-integrated-management.test.mjs` — 1 teste passou.

## Executor e versionamento

Executor: Codex. Commit: não realizado, conforme instrução.
