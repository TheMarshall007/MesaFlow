# Orquestrador MesaFlow

Requer Windows PowerShell 5.1 ou PowerShell 7, Git, Codex CLI autenticado e as ferramentas de teste do projeto. O worktree de execução nasce do HEAD atual. Os commits ficam na branch indicada no relatório. Revise e integre essa branch manualmente.

## Uso

Na raiz do repositório, configure os limites e `brainRoot` em `automation/mesaflow/config.json`. O orquestrador lê os blocos `mesaflow-task` das notas MESA no Léo Brain. A tabela do Brain é gerada a partir dos status dessas notas. Prioridades menores executam primeiro, respeitando dependências. A fila anterior permanece em `tasks.json` para preservar a retomada.

```powershell
.\automation\mesaflow\orchestrator.ps1 -PlanOnly
.\automation\mesaflow\orchestrator.ps1
```

Exemplo do bloco JSON a inserir na nota da tarefa no Brain. Marque a nota como `pronta` para executar. Os IDs devem ser únicos na fila completa.

```json
{
    "id": "MF-001",
    "title": "Corrigir a validação do formulário",
    "priority": 1,
    "dependsOn": [],
    "criteria": ["Campos obrigatórios exibem erro quando vazios"],
    "paths": ["client/", "test/features/"],
    "tests": [{ "command": "node", "args": ["--test", "test/features/arquivo.test.mjs"] }]
}
```

Os caminhos são relativos à raiz e usam `/`. Um caminho terminado em `/` permite alterações em toda a pasta. Os comandos de teste são executados diretamente, sem interpretação pelo shell. Use executáveis disponíveis no PATH.

## Retomada e registros

Execute o mesmo comando para retomar. O estado, os logs, os relatórios e o worktree ficam em `automation/mesaflow/runtime/`. Tarefas concluídas não são repetidas. O orquestrador registra início, bloqueio e commit validado na nota, regenera os quadros e cria commits locais no Brain. A entrega fica aguardando validação humana. Para liberar uma tarefa bloqueada por tentativas, revise suas alterações e use `-RetryBlocked`. Preserve o diretório de execução enquanto houver trabalho pendente. Se o estado ou o HEAD estiverem inconsistentes, revise manualmente antes de retomar.

O limite de tempo total é `maxMinutes`, o limite por tarefa é `taskMinutes` e `maxAttempts` limita as chamadas por tarefa. Erros desconhecidos são tratados como falhas técnicas. A detecção de limite do Codex depende das mensagens retornadas pela CLI.

## Energia

Por padrão nenhuma ação de energia é executada. Somente após validar o ambiente, use explicitamente `-PowerAction hibernate` ou `-PowerAction shutdown`. A ação ocorre após a gravação do relatório, inclusive em falha ou limite de uso. O desligamento aguarda 60 segundos e pode ser cancelado com `shutdown.exe /a`. Nenhum teste inicial deve usar esses parâmetros.

O sistema não faz push. Os testes e o Codex executam com as permissões do usuário e com a política `workspace-write` para o Codex. Revise a fila e os comandos de teste antes de iniciar.

## Memória e notificações

O supervisor usa um Windows Job Object com limite agregado `maxProcessTreeMemoryMB` para o worker e seus descendentes. Ao atingir 90% do limite, encerra a árvore. O limite adicional `maxPowerShellMemoryMB` monitora o worker. Se a proteção não puder ser aplicada, a execução não inicia. O limite cobre memória comprometida da árvore, e o supervisor permanece fora dela.

Com `windowsNotification: true`, uma notificação da área de trabalho é solicitada após salvar o relatório do supervisor em `runtime/runs/guard-*/guard-report.txt`. A exibição depende das configurações de notificações do Windows e de uma sessão interativa. Testes usam a notificação desativada. A ação de energia, quando solicitada explicitamente, permanece no supervisor.
