# MESA-055 — Jornada integrada do cliente

## Ambiente e passos

- Servidor MesaFlow iniciado pelo teste com `MESAFLOW_DB` apontando para um SQLite temporário recém-criado.
- Mesa exclusiva de QA criada nesse banco para evitar a seleção de comandas demo já abertas. O QR fixo foi aberto pela rota pública e o token devolvido foi usado como sessão do cliente.
- Com o React montado em jsdom, selecionar “Sem arroz” no temaki, adicionar ao carrinho e conferir a estimativa calculada pelo servidor.
- Informar “Sem cebolinha”, enviar à cozinha e verificar a opção e a observação diretamente nas tabelas `orders` e `order_items`.
- Conectar o EventSource à rota SSE real, autenticar a gerência, avançar o pedido para “Preparando” e confirmar a atualização na tela do cliente.
- Criar um chamado e verificar sua atualização SSE. Desmontar e montar novamente a tela com o mesmo token; verificar que o pedido e o estado persistem e que há somente uma linha de pedido.

## Resultado observado

Passou em banco novo, incluindo QR, catálogo, opção, observação, estimativa, envio, persistência, atualização de estado por SSE, chamado e recarga sem duplicação. Não foi reproduzida falha funcional no React nesta jornada; nenhuma alteração de implementação React foi necessária.

Capturas: não disponíveis. A tela foi exercitada em jsdom, sem navegador visual para gerar imagens.

## Validação

`node --test --test-concurrency=1 test/features/qa-integrated-customer.test.mjs` — 1 teste passou. O teste registra avisos do React sobre atualizações assíncronas do EventSource fora de `act`; não houve falha de asserção e os estados esperados foram observados.

## Executor e versionamento

Executor: Codex. Commit: não realizado, conforme instrução da tarefa.
