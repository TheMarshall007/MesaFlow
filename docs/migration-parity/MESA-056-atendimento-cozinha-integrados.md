# MESA-056 — Atendimento e cozinha integrados

## Ambiente e passos

- Servidor iniciado pelo teste com `MESAFLOW_DB` em arquivo SQLite temporário novo; concorrência do runner limitada a 1.
- Gerência emitiu convites de primeiro acesso e as sessões de garçom e cozinha foram vinculadas em dispositivos de teste.
- Criadas duas comandas e um chamado para cliente no banco isolado. Garçom assumiu o chamado e lançou um pedido em cada comanda.
- Uma conexão SSE autenticada como cozinha recebeu `ready` e `orders_changed` depois do lançamento do garçom. A sessão da cozinha consultou `/staff/state` e encontrou os dois pedidos.
- Verificados agrupamento ativado e produto elegível no estado persistido; confirmada a formação de lote com pedidos de produtos e opções iguais no mesmo estado.
- Cozinha avançou ambos os pedidos de `new` para `preparing` e `ready`. Garçom confirmou entrega de um pedido. SQL direto conferiu estados finais e três registros de histórico de transição para esse pedido.
- Tentativas proibidas foram feitas: garçom avançar preparo (403) e cozinha confirmar entrega (403).

## Resultado observado

Passou: chamado assumido, lançamento autenticado, atualização SSE entre as sessões, visibilidade dos pedidos pela cozinha, agrupamento elegível, progressão de preparo, confirmação de entrega e persistência/histórico no SQLite. As permissões barraram as duas ações indevidas. Não foi reproduzida falha funcional; nenhuma mudança de implementação React foi necessária.

O agrupamento foi validado pela função usada pela fila React, com as condições reais de elegibilidade do banco; o teste não afirma que houve uma captura visual ou validação manual em navegador. Capturas não disponíveis: a execução foi automatizada com API, banco temporário e teste da função de lote.

## Validação

`node --test --test-concurrency=1 test/features/qa-integrated-service.test.mjs` — 1 teste passou.

## Executor e versionamento

Executor: Codex. Commit: não realizado, conforme instrução da tarefa.
