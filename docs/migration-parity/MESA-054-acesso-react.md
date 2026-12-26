# MESA-054 — acesso à entrada React

## URLs e comportamento

- `/` serve `public/react/index.html` (entrada React).
- `/react/` serve a mesma entrada React. O diretório não é passado ao `readFile` como se fosse um arquivo.
- `/react/index.html` continua servindo a entrada diretamente.
- `/react/assets/...` continua sendo resolvido sob `public/react/`, preservando os caminhos de assets emitidos pelo build com base `/react/`.
- `/r/...` continua servindo a entrada React, e `/index.html` continua expondo o HTML legado.

## Implementação

O handler GET do servidor mapeia exatamente `/react/` para `/react/index.html`, junto das entradas já suportadas (`/` e rotas reconhecidas `/r/...`). Não altera nem redireciona os caminhos de assets.

## Evidência e validação

A auditoria QA-06 relata como falha reproduzida que, com o servidor de produção iniciado, `/react/` retorna “Arquivo não encontrado”, enquanto `/` abre React. A causa indicada também foi reproduzida por inspeção do handler: `/react/` era tratado como caminho de diretório e enviado diretamente a `readFile`.

Validação executada nesta tarefa:

- `node --test --test-concurrency=1 test/features/react-portal.test.mjs` — resultado registrado na execução; cobre resolução/navegação do portal no cliente.
- Não foi feita captura de navegador nem verificação HTTP nesta execução. O build `public/react/` não existe no checkout, e gerar esse artefato escreveria em `public/`, fora dos caminhos permitidos para a tarefa. Portanto, a resposta HTTP após a correção é uma consequência do mapeamento implementado, ainda não uma observação de runtime nesta execução.
- Assets, `/`, `/react/index.html`, `/r/...` e HTML legado não foram alterados pelo mapeamento; ainda precisam de validação HTTP integrada quando o bundle de produção estiver disponível.

Executor: Codex. Commit: não aplicável; nenhuma operação Git foi realizada.
