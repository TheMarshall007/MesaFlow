$ErrorActionPreference = 'Stop'
$fixture = Join-Path ([IO.Path]::GetTempPath()) ("mesaflow-limit-" + [guid]::NewGuid().ToString('N'))
$dir = Join-Path $fixture 'automation\mesaflow'
New-Item -ItemType Directory -Force $dir | Out-Null
foreach ($file in @('orchestrator.ps1','resource-guard.ps1','brain-sync.ps1')) {
    Copy-Item (Join-Path $PSScriptRoot $file) $dir
}
@'
const chunks = [];
setInterval(() => chunks.push(Buffer.alloc(8 * 1024 * 1024, 1)), 100);
'@ | Set-Content -Encoding ASCII (Join-Path $fixture 'grow.cjs')
@'
{"maxMinutes":2,"taskMinutes":1,"maxAttempts":1,"maxProcessTreeMemoryMB":256,"maxPowerShellMemoryMB":384,"windowsNotification":false,"codex":"node","codexArgs":["grow.cjs"]}
'@ | Set-Content -Encoding ASCII (Join-Path $dir 'config.json')
@'
[{"id":"T1","title":"Memory guard","priority":1,"dependsOn":[],"criteria":["guard"],"paths":["result.txt"],"tests":[{"command":"node","args":["--version"]}]}]
'@ | Set-Content -Encoding ASCII (Join-Path $dir 'tasks.json')
& git -C $fixture init | Out-Null
& git -C $fixture config user.name 'MesaFlow Smoke'
& git -C $fixture config user.email 'smoke@localhost'
& git -C $fixture add .
& git -C $fixture commit -m fixture | Out-Null
& (Join-Path $dir 'orchestrator.ps1') -Repository $fixture
$reports = @(Get-ChildItem (Join-Path $dir 'runtime\runs') -Filter guard-report.txt -Recurse)
if ($reports.Count -ne 1 -or (Get-Content $reports[0].FullName -Raw) -notmatch 'limite preventivo de mem') {
    throw "Proteção não foi confirmada. Inspecione $fixture"
}
Write-Host "Limite preventivo validado. Evidências em $fixture"
