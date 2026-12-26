# MESA-052 — textos em português

## Escopo e resultado

Corrigidos textos corrompidos em Gestão > Equipe e Gestão > Configurações, incluindo convites, permissões, QR, exceções por mesa, agrupamento da cozinha, diálogos, notificações e o prefixo padrão `Cartão`. Os textos já persistidos não foram alterados. O caractere de fechar diálogo voltou a ser `×`.

## Evidência e reprodução

- A ocorrência é reproduzida no código da revisão auditada: QA-04 aponta `ConfiguraÃ§Ãµes`, `permissÃµes` e sequências semelhantes em telas de equipe, configurações, cozinha, atendimento e QR.
- Passos descritos pela auditoria: abrir Gestão > Configurações e Gestão > Equipe; conferir títulos e permissões. Conferir também as mensagens e o prefixo na tela de cartões.
- QA-04 classifica a falha como reproduzida visualmente e no código. Esta execução não refez a captura visual nem percorreu as telas autenticadas; as capturas existentes são `react-1440x900-equipe-settings.png` e `react-1440x900-equipe-team.png` em `docs/migration-parity/evidence/QA-20261226/` no repositório de evidências QA informado na demanda.
- Nenhuma hipótese visual nova foi registrada.

## Verificação executada

Comando: `node --test --test-concurrency=1 test/features/settings-react-parity.test.mjs`

Resultado: 4 testes aprovados, 0 falhas. Cobriu salvamento e textos de sucesso, prefixo padrão do cartão, exceção/reset e preservação de uma mensagem de erro com acentos.

Executor: Codex. Commit: não criado, conforme instrução desta execução.
