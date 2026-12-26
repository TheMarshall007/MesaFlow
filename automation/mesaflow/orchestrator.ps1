[CmdletBinding()]
param(
    [string]$Repository,
    [switch]$PlanOnly,
    [switch]$RetryBlocked,
    [switch]$GuardedWorker,
    [ValidateSet('none','hibernate','shutdown')][string]$PowerAction = 'none'
)
$ErrorActionPreference = 'Stop'
if (!$PlanOnly) {
    if (!$GuardedWorker) {
        . (Join-Path $PSScriptRoot 'resource-guard.ps1')
        $exitCode = Start-MesaGuardedRun $PSCommandPath $Repository ([bool]$RetryBlocked) $PowerAction
        exit $exitCode
    }
    if (!$env:MESAFLOW_GUARD_EVENT) { throw 'Worker sem proteção de memória.' }
    $gate = [Threading.EventWaitHandle]::OpenExisting($env:MESAFLOW_GUARD_EVENT)
    try {
        if (!$gate.WaitOne(30000)) { throw 'Proteção de memória não inicializada.' }
    } finally { $gate.Dispose() }
    Remove-Item Env:\MESAFLOW_GUARD_EVENT -ErrorAction SilentlyContinue
}
if (!$Repository) { $Repository = Join-Path $PSScriptRoot '..\..' }
$Repository = (Resolve-Path $Repository).Path
$config = Get-Content -Encoding UTF8 -Raw (Join-Path $PSScriptRoot 'config.json') | ConvertFrom-Json
$parsedTasks = Get-Content -Encoding UTF8 -Raw (Join-Path $PSScriptRoot 'tasks.json') | ConvertFrom-Json
$tasks = @($parsedTasks)
$runtime = Join-Path $PSScriptRoot 'runtime'
New-Item -ItemType Directory -Force $runtime | Out-Null
$statePath = Join-Path $runtime 'state.json'
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss-ffff'
$runDir = Join-Path $runtime "runs\$stamp"
New-Item -ItemType Directory -Force $runDir | Out-Null
$lock = $null
$state = $null
$reason = 'concluido'
$deadline = (Get-Date).AddMinutes([double]$config.maxMinutes)

function Write-Event([string]$Message) {
    Add-Content -Encoding UTF8 (Join-Path $runDir 'events.log') "$(Get-Date -Format o) $Message"
}
function Write-Activity([string]$Message) {
    Write-Host "[$(Get-Date -Format HH:mm:ss)] $Message"
    Write-Event $Message
}
function Save-State {
    $temp = "$statePath.tmp"
    $state | ConvertTo-Json -Depth 20 | Set-Content -Encoding UTF8 $temp
    Move-Item -Force $temp $statePath
}
function Get-Record([string]$Id) {
    if (!$state) { return $null }
    if ($state.tasks -is [hashtable]) { return $state.tasks[$Id] }
    $property = $state.tasks.PSObject.Properties[$Id]
    if ($property) { return $property.Value }
    return $null
}
function Set-Record([string]$Id, $Record) {
    if ($state.tasks -is [hashtable]) { $state.tasks[$Id] = $Record }
    else { $state.tasks | Add-Member -NotePropertyName $Id -NotePropertyValue $Record -Force }
}
function Invoke-Git([string]$Dir, [string[]]$Arguments) {
    $info = New-Object System.Diagnostics.ProcessStartInfo
    $info.FileName = (Get-Command git -CommandType Application | Select-Object -First 1).Source
    $gitArgs = @('-C', $Dir) + $Arguments
    $info.Arguments = (($gitArgs | ForEach-Object { Quote-Argument ([string]$_) }) -join ' ')
    $info.UseShellExecute = $false
    $info.CreateNoWindow = $true
    $info.RedirectStandardOutput = $true
    $info.RedirectStandardError = $true
    $info.StandardOutputEncoding = [Text.Encoding]::UTF8
    $info.StandardErrorEncoding = [Text.Encoding]::UTF8
    $process = New-Object System.Diagnostics.Process
    $process.StartInfo = $info
    $verb = $Arguments | Where-Object { $_ -in @('status','diff','rev-parse','ls-files','write-tree','log','commit','add','worktree') } | Select-Object -First 1
    if (!$verb) { $verb = 'consulta' }
    Write-Activity "Git $verb | pasta: $Dir"
    [void]$process.Start()
    try {
        $stdout = [MesaBoundedLogPump]::Capture($process.StandardOutput, 1048576)
        $stderr = [MesaBoundedLogPump]::Capture($process.StandardError, 65536)
        $process.WaitForExit()
        $output = $stdout.GetAwaiter().GetResult()
        $diagnostic = $stderr.GetAwaiter().GetResult()
        if ($process.ExitCode -ne 0) { throw "Git falhou ($($process.ExitCode)): $diagnostic $output" }
        if ($diagnostic.Trim()) { Write-Event "Git: $($diagnostic.Trim())" }
        if ($output.Trim()) { return @($output.TrimEnd("`r", "`n") -split '\r?\n') }
    } finally { $process.Dispose() }
}
function Quote-Argument([string]$Value) {
    # Windows command line quoting for ProcessStartInfo.Arguments.
    return '"' + [regex]::Replace([regex]::Replace($Value, '(\\*)"', '$1$1\"'), '(\\+)$', '$1$1') + '"'
}
if (!('MesaBoundedLogPump' -as [type])) {
Add-Type -TypeDefinition @'
using System;
using System.IO;
using System.Text;
using System.Threading.Tasks;
using System.Collections.Concurrent;
public sealed class MesaBoundedLogPump {
    public readonly ConcurrentQueue<string> Lines = new ConcurrentQueue<string>();
    public static Task<string> Capture(StreamReader reader, int limit) {
        return Task.Run(() => {
            var result = new StringBuilder();
            var buffer = new char[4096];
            bool overflow = false;
            int count;
            while ((count = reader.Read(buffer, 0, buffer.Length)) > 0) {
                int take = Math.Min(count, limit - result.Length);
                if (take > 0) result.Append(buffer, 0, take);
                if (take < count) overflow = true;
            }
            if (overflow) throw new InvalidDataException("Saída Git excedeu o limite de captura.");
            return result.ToString();
        });
    }
    public Task Start(StreamReader reader, string path, bool events) {
        return Task.Run(() => {
            using (var writer = new StreamWriter(path, false, new UTF8Encoding(false))) {
                writer.AutoFlush = true;
                var buffer = new char[4096];
                var line = new StringBuilder();
                bool skip = false;
                long written = 0;
                int count;
                while ((count = reader.Read(buffer, 0, buffer.Length)) > 0) {
                    if (written < 8388608) {
                        int take = (int)Math.Min(count, 8388608 - written);
                        writer.Write(buffer, 0, take);
                        written += take;
                    }
                    if (!events) continue;
                    for (int i = 0; i < count; i++) {
                        char c = buffer[i];
                        if (c == '\n') {
                            if (!skip && Lines.Count < 64) Lines.Enqueue(line.ToString());
                            line.Clear(); skip = false;
                        } else if (!skip) {
                            if (line.Length >= 16384) { line.Clear(); skip = true; }
                            else if (c != '\r') line.Append(c);
                        }
                    }
                }
            }
        });
    }
}
'@
}
function Read-LogTail([string]$Path, [int]$MaxBytes = 32768) {
    if (!(Test-Path -LiteralPath $Path)) { return '' }
    $stream = [IO.File]::Open($Path, 'Open', 'Read', 'ReadWrite')
    try {
        $length = [int][math]::Min($stream.Length, $MaxBytes)
        [void]$stream.Seek(-$length, [IO.SeekOrigin]::End)
        $bytes = New-Object byte[] $length
        $read = $stream.Read($bytes, 0, $length)
        return [Text.Encoding]::UTF8.GetString($bytes, 0, $read)
    } finally { $stream.Dispose() }
}
function Invoke-Bounded([string]$Executable, [string[]]$Arguments, [string]$Dir, [string]$LogBase, [datetime]$Until, [string]$InputFile, [string]$Activity = '') {
    $remaining = [math]::Min(($Until - (Get-Date)).TotalMilliseconds, [int]::MaxValue)
    if ($remaining -le 0) { return @{ code = -1; timeout = $true } }
    $info = New-Object System.Diagnostics.ProcessStartInfo
    $info.FileName = (Get-Command $Executable -CommandType Application -ErrorAction Stop | Select-Object -First 1).Source
    $info.Arguments = (($Arguments | ForEach-Object { Quote-Argument ([string]$_) }) -join ' ')
    $info.WorkingDirectory = $Dir
    $info.UseShellExecute = $false
    $info.CreateNoWindow = $true
    $info.RedirectStandardOutput = $true
    $info.RedirectStandardError = $true
    $info.RedirectStandardInput = [bool]$InputFile
    $info.StandardOutputEncoding = [Text.Encoding]::UTF8
    $info.StandardErrorEncoding = [Text.Encoding]::UTF8
    $process = New-Object System.Diagnostics.Process
    $process.StartInfo = $info
    if (!$Activity) { $Activity = 'execução de processo' }
    Write-Activity "$Activity | iniciando $Executable | pasta: $Dir"
    if (!$InputFile) {
        $targets = @($Arguments | Where-Object { $_ -match '^test[/\\][\w./\\-]+\.(mjs|cjs|js|json)$' } | Select-Object -First 5)
        if ($targets.Count) { Write-Activity "Arquivos de teste: $($targets -join ', ')" }
    }
    Write-Host "Logs: $LogBase.stdout.log e $LogBase.stderr.log"
    [void]$process.Start()
    Write-Activity "$Activity | PID $($process.Id)"
    $pump = New-Object MesaBoundedLogPump
    $outTask = $pump.Start($process.StandardOutput, "$LogBase.stdout.log", $true)
    $errTask = $pump.Start($process.StandardError, "$LogBase.stderr.log", $false)
    $started = Get-Date
    $nextNotice = $started.AddSeconds(15)
    $finished = $false
    $memoryExceeded = $false
    try {
        if ($InputFile) {
            $bytes = [Text.Encoding]::UTF8.GetBytes([IO.File]::ReadAllText($InputFile))
            $process.StandardInput.BaseStream.Write($bytes, 0, $bytes.Length)
            $process.StandardInput.BaseStream.Close()
        }
        while (!$outTask.IsCompleted -or !$errTask.IsCompleted -or !$process.HasExited) {
            $self = [Diagnostics.Process]::GetCurrentProcess()
            try { $privateMb = $self.PrivateMemorySize64 / 1MB } finally { $self.Dispose() }
            $maxMb = 1536
            if ($config.maxPowerShellMemoryMB -gt 0) { $maxMb = [double]$config.maxPowerShellMemoryMB }
            if ($privateMb -gt $maxMb) {
                $memoryExceeded = $true
                Write-Host "Limite de memória do PowerShell atingido: $([int]$privateMb) MB. Encerrando subprocesso."
                if (!$process.HasExited) { & taskkill.exe /PID $process.Id /T /F | Out-Null }
                break
            }
            $line = $null
            for ($i = 0; $i -lt 16 -and $pump.Lines.TryDequeue([ref]$line); $i++) {
                if (!$line -or $line.Length -gt 16384) { continue }
                try {
                    $event = $line | ConvertFrom-Json -ErrorAction Stop
                    if ($event.type -eq 'item.completed' -and $event.item.type -eq 'agent_message') {
                        $message = [string]$event.item.text
                        if ($message.Length -gt 500) { $message = $message.Substring(0,500) + '...' }
                        Write-Host "[$(Get-Date -Format HH:mm:ss)] Codex: $message"
                    } elseif ($event.type -eq 'item.started' -and $event.item.type -eq 'command_execution') {
                        $commandText = [string]$event.item.command
                        $tool = [regex]::Match($commandText, '(?i)\b(git|rg|node|npm|npx|python|Get-ChildItem|Get-Content|Get-Command|Select-String|Test-Path)\b').Value
                        if (!$tool) { $tool = 'comando local' }
                        Write-Host "[$(Get-Date -Format HH:mm:ss)] Codex | $tool | $Activity"
                    }
                } catch { }
            }
            if ((Get-Date) -ge $nextNotice) {
                Write-Host "[$(Get-Date -Format HH:mm:ss)] $Executable ativo | PowerShell $([int]$privateMb) MB | PID $($process.Id)"
                $nextNotice = (Get-Date).AddSeconds(15)
            }
            if ((Get-Date) -ge $Until -and !$process.HasExited) {
                Write-Host 'Tempo limite atingido. Encerrando processo.'
                & taskkill.exe /PID $process.Id /T /F | Out-Null
                break
            }
            Start-Sleep -Milliseconds 100
        }
        $process.WaitForExit()
        [Threading.Tasks.Task]::WaitAll(@($outTask, $errTask))
        $finished = !$memoryExceeded -and (Get-Date) -lt $Until
        $code = $process.ExitCode
        Write-Activity "$Activity | $Executable encerrou com código $code"
    } finally {
        if (!$process.HasExited) { & taskkill.exe /PID $process.Id /T /F | Out-Null }
        $process.Dispose()
    }
    return @{ code = $code; timeout = !$finished; memoryExceeded = $memoryExceeded }
}
function Get-Changed([string]$Dir) {
    $tracked = @(Invoke-Git $Dir @('-c','core.quotepath=false','diff','--name-only','--no-renames','HEAD'))
    $untracked = @(Invoke-Git $Dir @('-c','core.quotepath=false','ls-files','--others','--exclude-standard') | Where-Object { $_ -notlike '.serena/*' })
    return @($tracked + $untracked | Where-Object { $_ } | Select-Object -Unique)
}
function Assert-Scope($Task, [string]$Dir) {
    foreach ($file in @(Get-Changed $Dir)) {
        if ($file -like 'public/*') {
            throw "Legado protegido: $file. Preserve a alteração e revise manualmente antes de continuar."
        }
        $allowed = $false
        foreach ($path in $Task.paths) {
            if ($path -eq '.' -or $file -eq $path -or ($path.EndsWith('/') -and $file.StartsWith($path, [StringComparison]::Ordinal))) { $allowed = $true }
        }
        if (!$allowed) { throw "Arquivo fora do escopo da tarefa: $file. Preserve-o e revise manualmente." }
    }
}
try {
    . (Join-Path $PSScriptRoot 'brain-sync.ps1')
    $brainTasks = @(Read-BrainTasks)
    $tasks = @($tasks) + $brainTasks
    if ($config.maxMinutes -le 0 -or $config.taskMinutes -le 0 -or $config.maxAttempts -lt 1 -or $config.maxAttempts -gt 10) { throw 'Limites inválidos.' }
    $ids = @{}
    foreach ($task in $tasks) {
        if ($task.id -notmatch '^[A-Za-z0-9_-]+$' -or $ids.ContainsKey($task.id)) { throw 'ID inválido ou duplicado.' }
        if (!$task.title -or !@($task.criteria).Count -or !@($task.paths).Count -or !@($task.tests).Count) { throw "Tarefa incompleta: $($task.id)" }
        foreach ($path in $task.paths) {
            if ($path -eq '.') { continue }
            if ($path -match '(^/|\\|:|(^|/)\.\.?(/|$)|[\*\?\[])') { throw "Caminho inválido: $path" }
        }
        $ids[$task.id] = $task
    }
    function Visit-Task([string]$Id, [hashtable]$Visiting, [hashtable]$Visited) {
        if (!$ids.ContainsKey($Id)) { throw "Dependência inexistente: $Id" }
        if ($Visiting.ContainsKey($Id)) { throw "Dependência circular: $Id" }
        if ($Visited.ContainsKey($Id)) { return }
        $Visiting[$Id] = $true
        foreach ($dep in $ids[$Id].dependsOn) { Visit-Task $dep $Visiting $Visited }
        $Visiting.Remove($Id)
        $Visited[$Id] = $true
    }
    $visited = @{}
    foreach ($task in $tasks) { Visit-Task $task.id @{} $visited }
    [void](Invoke-Git $Repository @('rev-parse','--show-toplevel'))
    if ($PlanOnly) {
        $tasks | Sort-Object priority,id | Select-Object id,title,priority,dependsOn
        return
    }
    $lock = [IO.File]::Open((Join-Path $runtime 'run.lock'), 'OpenOrCreate', 'ReadWrite', 'None')
    if (Test-Path $statePath) {
        $state = Get-Content -Encoding UTF8 -Raw $statePath | ConvertFrom-Json
    } else {
        $state = [pscustomobject]@{ branch = "automation/mesaflow-$stamp"; worktree = (Join-Path $runtime 'worktree'); tasks = @{} }
        Save-State
    }
    if (!(Test-Path (Join-Path $state.worktree '.git'))) {
        if (Test-Path $state.worktree) { throw 'Worktree incompleto. Revise manualmente.' }
        Invoke-Git $Repository @('worktree','add','-b',$state.branch,$state.worktree,'HEAD') | Out-Null
    }
    # ConvertFrom-Json returns a PSObject on Windows PowerShell 5.1.
    if ($RetryBlocked) {
        foreach ($task in $tasks) {
            $entry = Get-Record $task.id
            if ($entry.status -eq 'blocked' -or ($entry.status -eq 'running' -and $entry.attempts -ge $config.maxAttempts)) {
                Write-Event "Retomada autorizada de $($task.id), tentativas anteriores=$($entry.attempts)"
                $entry.status = 'running'
                $entry.attempts = 0
            }
        }
        Save-State
    }
    foreach ($task in $brainTasks) {
        $entry = Get-Record $task.id
        if ($entry -and $entry.status -eq 'done' -and $task.brainStatus -eq 'em andamento') {
            Update-BrainTask $task.id 'aguardando sua validação' "Checkpoint recuperado. Commit $($entry.commit), branch $($state.branch)."
        }
    }
    while ((Get-Date) -lt $deadline) {
        $eligible = @($tasks | Where-Object {
            $candidate = $_
            $record = Get-Record $candidate.id
            $ready = (!$record -or $record.status -eq 'running')
            if ($candidate.brainStatus -and $candidate.brainStatus -notin @('pronta','em andamento') -and
                !($RetryBlocked -and $candidate.brainStatus -eq 'bloqueada')) { $ready = $false }
            foreach ($dep in $candidate.dependsOn) { if ((Get-Record $dep).status -ne 'done') { $ready = $false } }
            $ready
        } | Sort-Object priority,id)
        if (!$eligible.Count) { break }
        $task = $eligible[0]
        $record = Get-Record $task.id
        if (!$record) {
            if (@(Get-Changed $state.worktree).Count) { throw 'Worktree contém alterações anteriores. Revise antes de iniciar outra tarefa.' }
            $head = Invoke-Git $state.worktree @('rev-parse','HEAD')
            $record = [pscustomobject]@{ status = 'running'; attempts = 0; commit = ''; title = $task.title; baseHead = [string]$head }
            Set-Record $task.id $record
            Save-State
        }
        $currentHead = [string](Invoke-Git $state.worktree @('rev-parse','HEAD'))
        if ($currentHead -ne $record.baseHead) {
            $parent = [string](Invoke-Git $state.worktree @('rev-parse','HEAD^'))
            $subject = [string](Invoke-Git $state.worktree @('log','-1','--format=%s'))
            if ($parent -ne $record.baseHead -or $subject -ne "$($task.id): $($task.title)" -or @(Get-Changed $state.worktree).Count) {
                throw 'HEAD alterado fora do fluxo esperado. Revise o worktree.'
            }
            $record.commit = $currentHead
            $record.status = 'done'
            Save-State
            continue
        }
        Assert-Scope $task $state.worktree
        $staged = @(Invoke-Git $state.worktree @('diff','--cached','--name-only'))
        if ($staged.Count) {
            if (!$RetryBlocked) { throw 'Índice Git preparado. Use -RetryBlocked após revisar as alterações.' }
            $changed = @(Get-Changed $state.worktree)
            if (@(Compare-Object ($staged | Sort-Object) ($changed | Sort-Object)).Count -or
                @(Invoke-Git $state.worktree @('diff','--name-only')).Count) {
                throw 'Índice e worktree divergem. Revise manualmente antes de recuperar o commit.'
            }
            $treeBefore = [string](Invoke-Git $state.worktree @('write-tree'))
            $index = 0
            foreach ($test in $task.tests) {
                $index++
                $testResult = Invoke-Bounded $test.command @($test.args) $state.worktree (Join-Path $runDir "$($task.id)-recovery-test-$index") $deadline '' "$($task.id) | $($task.title) | teste de recuperação $index/$(@($task.tests).Count)"
                if ($testResult.timeout -or $testResult.code -ne 0) { throw 'Teste de recuperação falhou. Índice preservado.' }
            }
            Assert-Scope $task $state.worktree
            if ([string](Invoke-Git $state.worktree @('rev-parse','HEAD')) -ne $record.baseHead -or
                [string](Invoke-Git $state.worktree @('write-tree')) -ne $treeBefore -or
                @(Invoke-Git $state.worktree @('diff','--name-only')).Count -or
                @(Compare-Object ($staged | Sort-Object) (@(Get-Changed $state.worktree) | Sort-Object)).Count) {
                throw 'Alterações durante a validação de recuperação. Índice preservado.'
            }
            Invoke-Git $state.worktree @('commit','-m',"$($task.id): $($task.title)") | Out-Null
            $record.commit = [string](Invoke-Git $state.worktree @('rev-parse','HEAD'))
            $record.status = 'done'
            Save-State
            Write-Event "Commit recuperado $($task.id) $($record.commit)"
            Update-BrainTask $task.id 'aguardando sua validação' "Commit de código $($record.commit), branch $($state.branch). Testes de recuperação passaram."
            continue
        }
        $taskDeadline = (Get-Date).AddMinutes([double]$config.taskMinutes)
        Update-BrainTask $task.id 'em andamento' "Execução na branch $($state.branch). Logs em $runDir."
        if ($taskDeadline -gt $deadline) { $taskDeadline = $deadline }
        while ($record.attempts -lt $config.maxAttempts -and (Get-Date) -lt $taskDeadline) {
            $record.attempts++
            Save-State
            Write-Event "Tarefa $($task.id), tentativa $($record.attempts)"
            $base = Join-Path $runDir "$($task.id)-$($record.attempts)"
            $promptFile = "$base.prompt.txt"
            $feedback = ''
            $previous = Get-ChildItem -Path (Join-Path $runtime "runs\*\$($task.id)-*stdout.log") -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending | Select-Object -First 1
            $failedTest = Get-ChildItem -Path (Join-Path $runtime "runs\*\$($task.id)-*test-*.stderr.log") -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending | Select-Object -First 1
            if ($previous) { $feedback += (Read-LogTail $previous.FullName 8192) }
            if ($failedTest) { $feedback += (Read-LogTail $failedTest.FullName 8192) }
            $prompt = @"
Implemente somente a tarefa $($task.id): $($task.title)
Critérios de aceitação:
$($task.criteria -join "`n")
Caminhos permitidos:
$($task.paths -join "`n")
Preserve alterações existentes desta tarefa. Corrija falhas da tentativa anterior se houver.
Não faça commits, push, alterações de configuração Git, exclusão de repositórios remotos ou ações de energia. Preserve trabalho preexistente. Execute testes direcionados quando necessário. Resuma decisões e resultados.
Implemente novas funcionalidades e correções de interface no React em client/src/. O legado em public/ é somente leitura e serve de referência visual e funcional. Não edite, remova ou renomeie arquivos do legado. Quando necessário, ajuste APIs compartilhadas em src/ e testes em test/ para atender o React. Compare com o legado no commit 1554152e62a2b947ebb996e75dbf8565ae00fd8f. Se a tarefa depender de mudar o legado, registre o bloqueio e preserve os arquivos.
Contexto da tentativa anterior, se houver:
$feedback
"@
            [IO.File]::WriteAllText($promptFile, $prompt)
            $cliArguments = @($config.codexArgs | Where-Object { $null -ne $_ }) + @('exec','--sandbox','workspace-write','--json','-')
            $result = Invoke-Bounded $config.codex $cliArguments $state.worktree $base $taskDeadline $promptFile "$($task.id) | $($task.title) | implementação, tentativa $($record.attempts)"
            $codexText = (Read-LogTail "$base.stdout.log") + (Read-LogTail "$base.stderr.log")
            if ($codexText -match '(?i)(usage limit|rate limit exceeded|usage_limit_reached|insufficient_quota|hit your.*limit)') {
                $reason = 'limite-codex'; Write-Event $reason; break
            }
            if ($result.memoryExceeded) { $reason = 'memoria-powershell-esgotada'; break }
            if ($result.timeout) { $reason = 'tempo-esgotado'; break }
            if ([string](Invoke-Git $state.worktree @('rev-parse','HEAD')) -ne $record.baseHead) {
                throw 'O Codex alterou HEAD. Revise o worktree antes de continuar.'
            }
            if (@(Invoke-Git $state.worktree @('diff','--cached','--name-only')).Count) {
                throw 'O índice Git contém alterações inesperadas. Revise manualmente.'
            }
            Assert-Scope $task $state.worktree
            if ($result.code -ne 0) { Write-Event "Codex falhou: $($result.code)"; continue }
            $passed = $true
            $index = 0
            foreach ($test in $task.tests) {
                $index++
                $testResult = Invoke-Bounded $test.command @($test.args) $state.worktree "$base-test-$index" $taskDeadline '' "$($task.id) | $($task.title) | teste $index/$(@($task.tests).Count)"
                Write-Event "Teste $index codigo $($testResult.code)"
                if ($testResult.timeout -or $testResult.code -ne 0) { $passed = $false; break }
            }
            if (!$passed) { continue }
            Assert-Scope $task $state.worktree
            if ([string](Invoke-Git $state.worktree @('rev-parse','HEAD')) -ne $record.baseHead -or
                @(Invoke-Git $state.worktree @('diff','--cached','--name-only')).Count) {
                throw 'Os testes alteraram HEAD ou o índice Git. Revise manualmente.'
            }
            $changed = @(Get-Changed $state.worktree)
            if (!$changed.Count) { throw 'Nenhuma alteração para validar e registrar.' }
            Invoke-Git $state.worktree (@('--literal-pathspecs','add','--') + $changed) | Out-Null
            Invoke-Git $state.worktree @('commit','-m',"$($task.id): $($task.title)") | Out-Null
            $record.commit = (Invoke-Git $state.worktree @('rev-parse','HEAD') | Select-Object -Last 1)
            $record.status = 'done'
            Save-State
            Write-Event "Concluída $($task.id) $($record.commit)"
            Update-BrainTask $task.id 'aguardando sua validação' "Commit de código $($record.commit), branch $($state.branch). Testes direcionados passaram. Logs em $runDir."
            break
        }
        if ($record.status -ne 'done') {
            if ($reason -eq 'concluido') { $reason = 'tentativas-ou-tempo-esgotados' }
            $record.status = 'blocked'
            Save-State
            Update-BrainTask $task.id 'bloqueada' "Motivo $reason. Tentativas $($record.attempts). Logs em $runDir."
            break
        }
        if ($reason -ne 'concluido') { break }
    }
    if ((Get-Date) -ge $deadline) { $reason = 'tempo-esgotado' }
} catch {
    $reason = "erro-tecnico: $($_.Exception.Message)"
    if ($lock -and $state -and $record -and $record.status -eq 'running') {
        $record.status = 'blocked'
        Save-State
        try { Update-BrainTask $task.id 'bloqueada' "$reason. Logs em $runDir." }
        catch { Write-Event "Falha ao registrar no Brain: $($_.Exception.Message)" }
    }
    Write-Event $reason
} finally {
    if (!$PlanOnly) {
        $report = @("MesaFlow — $(Get-Date -Format o)", "Encerramento: $reason", "Worktree: $($state.worktree)", "Branch: $($state.branch)", 'Tarefas:')
        foreach ($task in $tasks) {
            $entry = $null
            if ($state) { $entry = Get-Record $task.id }
            $report += "$($task.id) $($entry.status) tentativas=$($entry.attempts) commit=$($entry.commit) $($task.title)"
        }
        $report | Set-Content -Encoding UTF8 (Join-Path $runDir 'report.txt')
        Write-Host "Relatório: $runDir\report.txt"
    }
    if ($lock) { $lock.Dispose() }
}
if ($reason -like 'erro-tecnico*') { exit 1 }
