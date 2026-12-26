$ErrorActionPreference = 'Stop'
$fixture = Join-Path ([IO.Path]::GetTempPath()) ("mesaflow-brain-" + [guid]::NewGuid().ToString('N'))
$folder = Join-Path $fixture '10 - Projetos\MesaFlow\07 - Backlog e Tarefas'
New-Item -ItemType Directory -Force $folder, (Join-Path $fixture 'tools') | Out-Null
$utf8 = New-Object Text.UTF8Encoding($false)
$fence = ([string][char]96) * 3
$note = Join-Path $folder 'MESA-999 - Smoke.md'
$body = "---`nstatus: `"pronta`"`natualizado_em: `"2026-01-01`"`n---`n" +
    $fence + "mesaflow-task`n" + '{"id":"MESA-999","title":"Smoke","priority":1,"dependsOn":[],"criteria":["ok"],"paths":["result.txt"],"tests":[{"command":"node","args":[]}]}'
[IO.File]::WriteAllText($note, $body + "`n" + $fence + "`n", $utf8)
[IO.File]::WriteAllText((Join-Path $fixture 'Quadro.md'), 'initial', $utf8)
[IO.File]::WriteAllText((Join-Path $folder 'Quadro.md'), 'initial', $utf8)
$board = @'
from pathlib import Path
import sys
root = Path(sys.argv[2])
(root / "Quadro.md").write_text("updated", encoding="utf-8")
(root / "10 - Projetos/MesaFlow/07 - Backlog e Tarefas/Quadro.md").write_text("updated", encoding="utf-8")
'@
[IO.File]::WriteAllText((Join-Path $fixture 'tools/brain.py'), $board, $utf8)
function Invoke-Git([string]$Dir, [string[]]$Arguments) {
    $result = & git -C $Dir @Arguments
    if ($LASTEXITCODE -ne 0) { throw "Git falhou: $Arguments" }
    return $result
}
Invoke-Git $fixture @('init') | Out-Null
Invoke-Git $fixture @('config','user.name','MesaFlow Smoke') | Out-Null
Invoke-Git $fixture @('config','user.email','smoke@localhost') | Out-Null
Invoke-Git $fixture @('add','.') | Out-Null
Invoke-Git $fixture @('commit','-m','fixture') | Out-Null
$config = [pscustomobject]@{brainRoot=$fixture}
. (Join-Path $PSScriptRoot 'brain-sync.ps1')
$tasks = @(Read-BrainTasks)
if ($tasks.Count -ne 1 -or $tasks[0].id -ne 'MESA-999') { throw 'Leitura falhou.' }
Update-BrainTask 'MESA-999' 'em andamento' 'Teste de checkpoint'
if ((Invoke-Git $fixture @('status','--porcelain'))) { throw 'Brain permaneceu sujo.' }
if ((Invoke-Git $fixture @('rev-list','--count','HEAD')) -ne '2') { throw 'Commit ausente.' }
[IO.File]::AppendAllText($note, 'alteração externa', $utf8)
$rejected = $false
try { Update-BrainTask 'MESA-999' 'bloqueada' 'Teste' } catch { $rejected = $true }
if (!$rejected) { throw 'Alteração externa não foi protegida.' }
Write-Host "Smoke Brain aprovado. Evidências em $fixture"
