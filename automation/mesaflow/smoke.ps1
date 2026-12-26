$ErrorActionPreference = 'Stop'
$fixture = Join-Path ([IO.Path]::GetTempPath()) ("mesaflow-smoke-" + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Force (Join-Path $fixture 'automation\mesaflow') | Out-Null
$automation = Join-Path $fixture 'automation\mesaflow'
Copy-Item (Join-Path $PSScriptRoot 'orchestrator.ps1') $automation
Copy-Item (Join-Path $PSScriptRoot 'brain-sync.ps1') $automation
Copy-Item (Join-Path $PSScriptRoot 'resource-guard.ps1') $automation
@'
require('node:fs').writeFileSync('result.txt', 'ok');
'@ | Set-Content -Encoding ASCII (Join-Path $fixture 'mock.cjs')
@'
{"maxMinutes":2,"taskMinutes":1,"maxAttempts":2,"codex":"node","codexArgs":["mock.cjs"],"windowsNotification":false}
'@ | Set-Content -Encoding ASCII (Join-Path $automation 'config.json')
@'
[{"id":"T1","title":"Smoke","priority":1,"dependsOn":[],"criteria":["result exists"],"paths":["result.txt"],"tests":[{"command":"node","args":["-e","if(require('fs').readFileSync('result.txt','utf8')!=='ok')process.exit(1)"]}]}]
'@ | Set-Content -Encoding ASCII (Join-Path $automation 'tasks.json')
& git -C $fixture init | Out-Null
& git -C $fixture config user.name 'MesaFlow Smoke'
& git -C $fixture config user.email 'smoke@localhost'
& git -C $fixture add .
& git -C $fixture commit -m 'fixture' | Out-Null
& (Join-Path $automation 'orchestrator.ps1') -Repository $fixture
if ($LASTEXITCODE -ne 0) {
    Get-ChildItem -Recurse -Filter report.txt (Join-Path $automation 'runtime') | ForEach-Object { Get-Content $_.FullName }
    throw "Orquestrador falhou em $fixture"
}
$state = Get-Content -Raw (Join-Path $automation 'runtime\state.json') | ConvertFrom-Json
if ($state.tasks.T1.status -ne 'done') { throw "Smoke falhou. Inspecione $fixture" }
& (Join-Path $automation 'orchestrator.ps1') -Repository $fixture
if ($LASTEXITCODE -ne 0) { throw 'Retomada falhou.' }
$count = & git -C $state.worktree rev-list --count HEAD
if ($count -ne '2') { throw 'Retomada criou commit inesperado.' }
Write-Host "Smoke aprovado. Evidências em $fixture"
