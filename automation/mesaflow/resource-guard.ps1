if (!('MesaResourceJob' -as [type])) {
Add-Type -TypeDefinition @'
using System;
using System.ComponentModel;
using System.Diagnostics;
using System.Runtime.InteropServices;
public sealed class MesaResourceJob : IDisposable {
    [StructLayout(LayoutKind.Sequential)] struct Basic {
        public long ProcessTime, JobTime;
        public uint Flags;
        public UIntPtr MinWorkingSet, MaxWorkingSet;
        public uint ActiveProcesses;
        public UIntPtr Affinity;
        public uint Priority, Scheduling;
    }
    [StructLayout(LayoutKind.Sequential)] struct Io {
        public ulong ReadOps, WriteOps, OtherOps, ReadBytes, WriteBytes, OtherBytes;
    }
    [StructLayout(LayoutKind.Sequential)] struct Extended {
        public Basic Basic;
        public Io Io;
        public UIntPtr ProcessMemory, JobMemory, PeakProcessMemory, PeakJobMemory;
    }
    [DllImport("kernel32.dll", CharSet=CharSet.Unicode, SetLastError=true)]
    static extern IntPtr CreateJobObject(IntPtr attributes, string name);
    [DllImport("kernel32.dll", SetLastError=true)]
    static extern bool SetInformationJobObject(IntPtr job, int info, ref Extended data, uint size);
    [DllImport("kernel32.dll", SetLastError=true)]
    static extern bool QueryInformationJobObject(IntPtr job, int info, out Extended data, uint size, IntPtr returned);
    [DllImport("kernel32.dll", SetLastError=true)]
    static extern bool AssignProcessToJobObject(IntPtr job, IntPtr process);
    [DllImport("kernel32.dll", SetLastError=true)]
    static extern bool TerminateJobObject(IntPtr job, uint code);
    [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr handle);
    IntPtr handle;
    public MesaResourceJob(ulong bytes) {
        handle = CreateJobObject(IntPtr.Zero, null);
        if (handle == IntPtr.Zero) throw new Win32Exception();
        var info = new Extended();
        info.Basic.Flags = 0x200 | 0x2000; // JOB_MEMORY, KILL_ON_JOB_CLOSE
        info.JobMemory = new UIntPtr(bytes);
        if (!SetInformationJobObject(handle, 9, ref info, (uint)Marshal.SizeOf(typeof(Extended)))) {
            var error = new Win32Exception(); Dispose(); throw error;
        }
    }
    public void Assign(Process process) {
        if (!AssignProcessToJobObject(handle, process.Handle)) throw new Win32Exception();
    }
    public ulong PeakBytes() {
        Extended info;
        if (!QueryInformationJobObject(handle, 9, out info, (uint)Marshal.SizeOf(typeof(Extended)), IntPtr.Zero))
            throw new Win32Exception();
        return info.PeakJobMemory.ToUInt64();
    }
    public void Stop() { if (!TerminateJobObject(handle, 1)) throw new Win32Exception(); }
    public void Dispose() { if (handle != IntPtr.Zero) { CloseHandle(handle); handle = IntPtr.Zero; } }
}
'@
}
function Send-MesaNotification([string]$Message) {
    $icon = $null
    try {
        Add-Type -AssemblyName System.Windows.Forms
        Add-Type -AssemblyName System.Drawing
        $icon = New-Object System.Windows.Forms.NotifyIcon
        $icon.Icon = [Drawing.SystemIcons]::Information
        $icon.Text = 'MesaFlow'
        $icon.Visible = $true
        $icon.ShowBalloonTip(5000, 'MesaFlow', $Message, [System.Windows.Forms.ToolTipIcon]::Info)
        $until = (Get-Date).AddSeconds(6)
        while ((Get-Date) -lt $until) {
            [System.Windows.Forms.Application]::DoEvents()
            Start-Sleep -Milliseconds 100
        }
    } catch { Write-Warning "Notificação Windows indisponível: $($_.Exception.Message)" }
    finally { if ($icon) { $icon.Dispose() } }
}
function Start-MesaGuardedRun([string]$Script, [string]$Repository, [bool]$Retry, [string]$PowerAction) {
    $config = Get-Content -Raw -Encoding UTF8 (Join-Path $PSScriptRoot 'config.json') | ConvertFrom-Json
    $limit = 1024
    if ($config.maxProcessTreeMemoryMB) { $limit = [int]$config.maxProcessTreeMemoryMB }
    if ($limit -lt 256 -or $limit -gt 8192) { throw 'Limite de memória da árvore inválido (256 a 8192 MB).' }
    $hostLimit = 384
    if ($config.maxPowerShellMemoryMB -gt 0) { $hostLimit = [int]$config.maxPowerShellMemoryMB }
    $hostProcess = [Diagnostics.Process]::GetCurrentProcess()
    try {
        if ($hostProcess.PrivateMemorySize64 / 1MB -gt $hostLimit) {
            throw "O terminal já excede $hostLimit MB. Abra um novo PowerShell antes de executar."
        }
    } finally { $hostProcess.Dispose() }
    $eventName = 'Local\MesaFlow-' + [guid]::NewGuid().ToString('N')
    $gate = New-Object Threading.EventWaitHandle($false, [Threading.EventResetMode]::ManualReset, $eventName)
    $job = $null
    $process = $null
    $assigned = $false
    $code = 1
    $reason = 'falha na proteção de memória'
    $peak = 0
    try {
        $job = [MesaResourceJob]::new([uint64]($limit * 1MB))
        $info = New-Object Diagnostics.ProcessStartInfo
        $info.FileName = Join-Path $PSHOME 'powershell.exe'
        if (!(Test-Path $info.FileName)) { $info.FileName = Join-Path $PSHOME 'pwsh.exe' }
        # Quote arguments according to Windows command-line rules.
        $values = @('-NoProfile','-File',$Script,'-GuardedWorker')
        if ($Repository) { $values += @('-Repository',$Repository) }
        if ($Retry) { $values += '-RetryBlocked' }
        $info.Arguments = (($values | ForEach-Object {
            '"' + [regex]::Replace([regex]::Replace([string]$_, '(\*)"', '$1$1\"'), '(\+)$', '$1$1') + '"'
        }) -join ' ')
        $info.UseShellExecute = $false
        $info.EnvironmentVariables['MESAFLOW_GUARD_EVENT'] = $eventName
        $process = [Diagnostics.Process]::Start($info)
        $job.Assign($process)
        $assigned = $true
        [void]$gate.Set()
        Write-Host "Proteção ativa | árvore de processos: $limit MB"
        $reason = 'processo encerrado'
        while (!$process.WaitForExit(500)) {
            $hostProcess = [Diagnostics.Process]::GetCurrentProcess()
            try { $hostMb = $hostProcess.PrivateMemorySize64 / 1MB } finally { $hostProcess.Dispose() }
            if ($hostMb -gt $hostLimit) {
                $reason = 'limite de memória do terminal'
                $job.Stop()
                break
            }
            $peak = [math]::Max([double]$peak, [double]$job.PeakBytes() / 1MB)
            if ($peak -ge ($limit * 0.9)) {
                $reason = 'limite preventivo de memória'
                Write-Warning "$reason ($([int]$peak) MB). Encerrando a árvore."
                $job.Stop()
                break
            }
        }
        $process.WaitForExit()
        $peak = [math]::Max([double]$peak, [double]$job.PeakBytes() / 1MB)
        $code = $process.ExitCode
        if ($reason -like 'limite*') { $code = 1 }
    } catch {
        $reason = "falha no supervisor: $($_.Exception.Message)"
        Write-Warning $reason
        $code = 1
    } finally {
        if ($process -and !$assigned -and !$process.HasExited) { $process.Kill() }
        if ($job) { $job.Dispose() }
        if ($process) { $process.Dispose() }
        $gate.Dispose()
    }
    $dir = Join-Path $PSScriptRoot ('runtime\runs\guard-' + (Get-Date -Format 'yyyyMMdd-HHmmss-ffff'))
    New-Item -ItemType Directory -Force $dir | Out-Null
    $report = Join-Path $dir 'guard-report.txt'
    @("MesaFlow: $reason", "Código: $code", "Pico da árvore: $([int]$peak) MB", "Limite: $limit MB") |
        Set-Content -Encoding UTF8 $report
    Write-Host "Relatório do supervisor: $report"
    if ($config.windowsNotification -ne $false) {
        Send-MesaNotification "Execução encerrada. $reason. Código $code."
    }
    # A ação de energia fica no supervisor, após relatório e notificação.
    if ($assigned -and $PowerAction -ne 'none') {
        if ($PowerAction -eq 'hibernate') { & shutdown.exe /h }
        elseif ($PowerAction -eq 'shutdown') { & shutdown.exe /s /t 60 }
    }
    return $code
}
