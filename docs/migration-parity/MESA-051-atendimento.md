# MESA-051 · Atendimento na landing

## Passos e resultados

1. Abrir a landing e localizar “A equipe está ocupada?”. A auditoria QA-02 registrou a arte na coluna direita e texto/controles na esquerda, com sobreposição; reproduzido visualmente na revisão base `3a48a8a` (evidências legadas e React referenciadas abaixo).
2. Aguardar o avanço da demonstração e clicar em “Solicitar atendimento”. QA-03 confirmou no código que o clique executava `run()` e zerava fase e progresso; o mesmo comportamento foi relatado pelo usuário. A interação visual ainda estava pendente na auditoria.
3. Validar a correção: a arte fica à esquerda e texto/controles à direita em desktop; o clique leva a “Chamado enviado”, mantém o ciclo e o progresso não fica abaixo de 56%; não dispara chamado real.
4. Avançar o relógio controlado do teste: `problem` → `sent` → `claimed` → `arrived`. Sair da seção limpa a demonstração; voltar inicia outro ciclo.
5. Ativar `prefers-reduced-motion`: a demonstração não inicia sozinha; o clique ainda avança a prévia sem reiniciar ciclo nem enviar chamado.

## Resultado

- Corrigido o grid específico de atendimento para desktop e empilhamento em telas estreitas.
- O clique avança apenas quando a fase está em `problem`; cliques durante as fases seguintes não reiniciam a demonstração. O estado e a mensagem deixam explícito que se trata de exemplo e nenhum chamado real foi enviado.
- Fases e retorno à seção verificados no teste com timers controlados. Movimento reduzido verificado em teste.

## Teste

Comando: `node --test --test-concurrency=1 test/features/react-landing-page.test.mjs`

Resultado: 3 testes passaram, 0 falharam.

## Capturas e limitações

Capturas da auditoria base disponíveis em `C:/Projetos/MesaFlow/MesaFlow-QA/docs/migration-parity/evidence/QA-20261226/`:

- `legacy-1440x900-request-service.png`
- `react-1440x900-request-service.png`

Não foi gerada nova captura nesta execução. A inversão e sobreposição de QA-02 são falha visual reproduzida na auditoria; a reinicialização em QA-03 foi confirmada no código e relatada pelo usuário, mas ainda não tinha captura visual. Os testes desta tarefa validam DOM, estados e timers, não substituem a comparação visual manual em navegador.

Executor: Codex, execução MESA-051. Commit: não criado, conforme instrução da tarefa.
