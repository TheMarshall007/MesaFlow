# O bloco mesaflow-task das notas prontas é a fonte das tarefas executáveis.
$brainFiles = @{}
function Read-BrainTasks {
    if (!$config.brainRoot) { return @() }
    $folder = Join-Path $config.brainRoot '10 - Projetos\MesaFlow\07 - Backlog e Tarefas'
    if (!(Test-Path -LiteralPath $folder)) { throw 'Léo Brain indisponível.' }
    $items = @()
    foreach ($file in Get-ChildItem -LiteralPath $folder -Filter 'MESA-*.md' -File) {
        $content = [IO.File]::ReadAllText($file.FullName)
        $match = [regex]::Match($content, '(?s)\x60\x60\x60mesaflow-task\r?\n(.*?)\r?\n\x60\x60\x60')
        if (!$match.Success) { continue }
        $task = $match.Groups[1].Value | ConvertFrom-Json
        $statusMatch = [regex]::Match($content, '(?m)^status:\s*"?([^"\r\n]+)')
        if (!$statusMatch.Success) { throw "Status ausente: $($file.Name)" }
        $task | Add-Member -NotePropertyName brainStatus -NotePropertyValue $statusMatch.Groups[1].Value.Trim() -Force
        if ($brainFiles.ContainsKey($task.id)) { throw "ID duplicado no Brain: $($task.id)" }
        $brainFiles[$task.id] = $file.FullName
        $items += $task
    }
    return $items
}
function Update-BrainTask([string]$Id, [string]$Status, [string]$Detail) {
    if (!$brainFiles.ContainsKey($Id)) { return }
    $file = $brainFiles[$Id]
    $root = (Resolve-Path $config.brainRoot).Path
    $relative = $file.Substring($root.Length).TrimStart([char[]]'\/').Replace('\','/')
    $boards = @('Quadro.md','10 - Projetos/MesaFlow/07 - Backlog e Tarefas/Quadro.md')
    if (@(Invoke-Git $root (@('status','--porcelain','--',$relative) + $boards)).Count) {
        throw "Nota Brain alterada fora do orquestrador: $relative. Preserve e revise."
    }
    $content = [IO.File]::ReadAllText($file)
    $front = [regex]::Match($content, '(?s)^---\r?\n.*?\r?\n---')
    if (!$front.Success -or $front.Value -notmatch '(?m)^status:') { throw "Metadados inválidos: $relative" }
    $newFront = [regex]::Replace($front.Value, '(?m)^status:[^\r\n]*', "status: `"$Status`"")
    $newFront = [regex]::Replace($newFront, '(?m)^atualizado_em:[^\r\n]*', "atualizado_em: `"$(Get-Date -Format yyyy-MM-dd)`"")
    $content = $newFront + $content.Substring($front.Length)
    $content += "`r`n`r`n## Checkpoint do orquestrador $(Get-Date -Format o)`r`n`r`n- $Status. $Detail`r`n"
    [IO.File]::WriteAllText($file, $content, (New-Object Text.UTF8Encoding($false)))
    & python (Join-Path $root 'tools/brain.py') --root $root board MesaFlow
    if ($LASTEXITCODE -ne 0) { throw 'Falha ao atualizar quadros do Brain. Preserve as alterações para revisão.' }
    Invoke-Git $root (@('commit','--only','-m',"docs: checkpoint $Id",'--',$relative) + $boards) | Out-Null
}
