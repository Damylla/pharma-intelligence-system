<#
.SYNOPSIS
    Pharma Intelligence System — Production Windows Lifecycle Launcher (PowerShell 5.1+).

.DESCRIPTION
    Automatically manages PostgreSQL 18 cluster startup (existing cluster only),
    environment preflight validation, FastAPI backend startup with /api/ready DB verification,
    Vite React frontend startup with strict port enforcement and proxied API verification,
    duplicate-instance detection, sanitized logging, partial-startup rollback, and graceful shutdown.

.PARAMETER NoBrowser
    Do not open the web browser automatically after startup completes.

.PARAMETER Diagnostics
    Run non-destructive environment, PostgreSQL, dependency, and port diagnostics and exit.

.PARAMETER SmokeTest
    Run full end-to-end startup, verify proxied API data, and immediately perform graceful shutdown.

.PARAMETER KeepPostgres
    Keep a launcher-started PostgreSQL cluster running after shutdown (external clusters are always preserved).

.PARAMETER BackendPort
    Override backend TCP port (default: 8000 or launcher.config.json).

.PARAMETER FrontendPort
    Override frontend TCP port (default: 5173 or launcher.config.json).

.PARAMETER PgBinDir
    Override PostgreSQL bin directory (default: C:\Program Files\PostgreSQL\18\bin).

.PARAMETER PgDataDir
    Override existing PostgreSQL data directory (default: %USERPROFILE%\PostgreSQL\pharma-data).

.PARAMETER EnvFile
    Override path to the .env configuration file (default: <project>\.env).

.PARAMETER ConfigFile
    Override path to launcher.config.json.

.PARAMETER BackendTimeoutSec
    Seconds to wait for FastAPI readiness (default: 60).

.PARAMETER FrontendTimeoutSec
    Seconds to wait for Vite HTTP + proxy readiness (default: 45).

.PARAMETER PgTimeoutSec
    Seconds to wait for PostgreSQL readiness (default: 30).

.PARAMETER StopSignalFile
    Optional path; when this file appears, the running launcher performs a graceful shutdown.
#>

[CmdletBinding()]
param(
    [switch]$NoBrowser,
    [switch]$Diagnostics,
    [switch]$SmokeTest,
    [switch]$KeepPostgres,
    [int]$BackendPort = 0,
    [int]$FrontendPort = 0,
    [string]$PgBinDir = "",
    [string]$PgDataDir = "",
    [string]$EnvFile = "",
    [string]$ConfigFile = "",
    [int]$BackendTimeoutSec = 0,
    [int]$FrontendTimeoutSec = 0,
    [int]$PgTimeoutSec = 0,
    [string]$StopSignalFile = ""
)

$ErrorActionPreference = "Continue"

try {
    [Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
} catch { }

# ---------------------------------------------------------------------------
# 1. Script-Relative Paths & Layered Configuration
# ---------------------------------------------------------------------------
$ProjectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$LogsDir = Join-Path $ProjectRoot "logs"
$RuntimeDir = Join-Path $ProjectRoot ".runtime"
$StateFile = Join-Path $RuntimeDir "launcher-state.json"
$LauncherLog = Join-Path $LogsDir "launcher.log"
$BackendOutLog = Join-Path $LogsDir "backend.stdout.log"
$BackendErrLog = Join-Path $LogsDir "backend.stderr.log"
$FrontendOutLog = Join-Path $LogsDir "frontend.stdout.log"
$FrontendErrLog = Join-Path $LogsDir "frontend.stderr.log"
$PgLogFile = Join-Path $LogsDir "postgres.log"

if (-not (Test-Path -LiteralPath $LogsDir)) {
    New-Item -ItemType Directory -Path $LogsDir -Force | Out-Null
}
if (-not (Test-Path -LiteralPath $RuntimeDir)) {
    New-Item -ItemType Directory -Path $RuntimeDir -Force | Out-Null
}

# In-memory secret list for log sanitization (NEVER written or echoed)
$script:SecretValues = New-Object System.Collections.Generic.List[string]
$script:StartedPostgresByLauncher = $false
$script:BackendProc = $null
$script:BackendListenerPid = 0
$script:FrontendProc = $null
$script:FrontendListenerPid = 0
$script:ShutdownExecuted = $false
$script:ResolvedPgBinDir = ""
$script:ResolvedPgDataDir = ""
$script:ResolvedPgHost = "127.0.0.1"
$script:ResolvedPgPort = 5432
$script:ResolvedBackendPort = 8000
$script:ResolvedFrontendPort = 5173
$script:KeepPgEffective = $false

function Protect-SanitizedText {
    param([string]$Text)
    if ([string]::IsNullOrEmpty($Text)) { return "" }
    $clean = $Text
    foreach ($secret in $script:SecretValues) {
        if (-not [string]::IsNullOrEmpty($secret) -and $secret.Length -ge 3) {
            $clean = $clean.Replace($secret, "***REDACTED***")
        }
    }
    $clean = [System.Text.RegularExpressions.Regex]::Replace(
        $clean,
        '(?i)(postgresql(?:\+psycopg2)?://[^:\s/]+:)([^@\s]+)(@)',
        '$1***REDACTED***$3'
    )
    $clean = [System.Text.RegularExpressions.Regex]::Replace(
        $clean,
        '(?i)(password\s*[:=]\s*)([^\s,;''"]+)',
        '$1***REDACTED***'
    )
    return $clean
}

function Write-LauncherLog {
    param(
        [string]$Level,
        [string]$Message
    )
    $ts = (Get-Date).ToString("yyyy-MM-dd HH:mm:ss")
    $safe = Protect-SanitizedText $Message
    $line = "[$ts] [$Level] $safe"
    try {
        Add-Content -LiteralPath $LauncherLog -Value $line -Encoding UTF8 -ErrorAction SilentlyContinue
    } catch { }
}

function Write-Step {
    param([string]$Tag, [string]$Message, [string]$Color = "Gray")
    $safe = Protect-SanitizedText $Message
    Write-LauncherLog -Level $Tag -Message $safe
    Write-Host ("  [{0}] {1}" -f $Tag, $safe) -ForegroundColor $Color
}

function Write-Ok {
    param([string]$Message)
    Write-Step -Tag "OK" -Message $Message -Color "Green"
}

function Write-Info {
    param([string]$Message)
    Write-Step -Tag "INFO" -Message $Message -Color "Cyan"
}

function Write-WarnMsg {
    param([string]$Message)
    Write-Step -Tag "WARN" -Message $Message -Color "Yellow"
}

function Write-FailMsg {
    param([string]$Message)
    Write-Step -Tag "ERROR" -Message $Message -Color "Red"
}

function ConvertTo-Win32Arg {
    param([string]$Arg)
    if ($null -eq $Arg) { return '""' }
    if ($Arg.Length -eq 0) { return '""' }
    if ($Arg -notmatch '[\s"]') { return $Arg }
    $sb = New-Object System.Text.StringBuilder
    [void]$sb.Append('"')
    $bs = 0
    for ($i = 0; $i -lt $Arg.Length; $i++) {
        $ch = $Arg[$i]
        if ($ch -eq '\') {
            $bs++
        } elseif ($ch -eq '"') {
            [void]$sb.Append('\', ($bs * 2) + 1)
            [void]$sb.Append('"')
            $bs = 0
        } else {
            if ($bs -gt 0) {
                [void]$sb.Append('\', $bs)
                $bs = 0
            }
            [void]$sb.Append($ch)
        }
    }
    if ($bs -gt 0) {
        [void]$sb.Append('\', $bs * 2)
    }
    [void]$sb.Append('"')
    return $sb.ToString()
}

function Join-Win32Args {
    param([string[]]$ArgsList)
    $quoted = @()
    foreach ($a in $ArgsList) {
        $quoted += (ConvertTo-Win32Arg $a)
    }
    return ($quoted -join " ")
}

function Invoke-NativeCommand {
    param(
        [string]$FilePath,
        [string[]]$Arguments = @(),
        [string]$WorkingDirectory = $ProjectRoot,
        [hashtable]$EnvironmentOverrides = @{},
        [int]$TimeoutMs = 20000
    )
    $psi = New-Object System.Diagnostics.ProcessStartInfo
    $psi.FileName = $FilePath
    $psi.Arguments = Join-Win32Args $Arguments
    $psi.WorkingDirectory = $WorkingDirectory
    $psi.UseShellExecute = $false
    $psi.CreateNoWindow = $true
    $psi.RedirectStandardOutput = $true
    $psi.RedirectStandardError = $true
    $psi.StandardOutputEncoding = New-Object System.Text.UTF8Encoding($false)
    $psi.StandardErrorEncoding = New-Object System.Text.UTF8Encoding($false)

    foreach ($k in $EnvironmentOverrides.Keys) {
        $psi.EnvironmentVariables[$k] = [string]$EnvironmentOverrides[$k]
    }

    $proc = New-Object System.Diagnostics.Process
    $proc.StartInfo = $psi

    try {
        [void]$proc.Start()
        $outTask = $proc.StandardOutput.ReadToEndAsync()
        $errTask = $proc.StandardError.ReadToEndAsync()
        $exited = $proc.WaitForExit($TimeoutMs)
        if (-not $exited) {
            try { $proc.Kill() } catch { }
            return [PSCustomObject]@{
                ExitCode = -1
                TimedOut = $true
                StdOut   = ""
                StdErr   = "[Timed out after ${TimeoutMs}ms]"
            }
        }
        $proc.WaitForExit()
        $null = [System.Threading.Tasks.Task]::WaitAll(@($outTask, $errTask), 3000)
        $outText = if ($outTask.IsCompleted) { $outTask.Result } else { "" }
        $errText = if ($errTask.IsCompleted) { $errTask.Result } else { "" }
        return [PSCustomObject]@{
            ExitCode = $proc.ExitCode
            TimedOut = $false
            StdOut   = $outText.Trim()
            StdErr   = $errText.Trim()
        }
    } finally {
        $proc.Dispose()
    }
}

function Parse-DotEnvFile {
    param([string]$Path)
    $map = @{}
    if (-not (Test-Path -LiteralPath $Path)) {
        return $map
    }
    $lines = Get-Content -LiteralPath $Path -Encoding UTF8 -ErrorAction SilentlyContinue
    foreach ($raw in $lines) {
        if ($null -eq $raw) { continue }
        $line = $raw.Trim()
        if ($line.Length -eq 0 -or $line.StartsWith("#")) { continue }
        $idx = $line.IndexOf("=")
        if ($idx -lt 1) { continue }
        $key = $line.Substring(0, $idx).Trim()
        $val = $line.Substring($idx + 1).Trim()
        if (($val.StartsWith('"') -and $val.EndsWith('"')) -or ($val.StartsWith("'") -and $val.EndsWith("'"))) {
            if ($val.Length -ge 2) {
                $val = $val.Substring(1, $val.Length - 2)
            }
        }
        $map[$key] = $val
        if ($key -match '(?i)(PASSWORD|SECRET|TOKEN|KEY)') {
            if (-not [string]::IsNullOrEmpty($val) -and -not $script:SecretValues.Contains($val)) {
                [void]$script:SecretValues.Add($val)
            }
        }
    }
    return $map
}

function Invoke-HttpProbe {
    param(
        [string]$Url,
        [int]$TimeoutMs = 2500
    )
    $req = $null
    $resp = $null
    try {
        $req = [System.Net.HttpWebRequest]::Create($Url)
        $req.Method = "GET"
        $req.Proxy = $null
        $req.Timeout = $TimeoutMs
        $req.ReadWriteTimeout = $TimeoutMs
        $req.AllowAutoRedirect = $true
        $resp = [System.Net.HttpWebResponse]$req.GetResponse()
        $stream = $resp.GetResponseStream()
        $reader = New-Object System.IO.StreamReader($stream, [System.Text.Encoding]::UTF8)
        $body = $reader.ReadToEnd()
        $reader.Close()
        $statusCode = [int]$resp.StatusCode
        $resp.Close()
        return [PSCustomObject]@{
            Reachable  = $true
            StatusCode = $statusCode
            Body       = $body
            Error      = ""
        }
    } catch [System.Net.WebException] {
        $we = $_.Exception
        if ($null -ne $we.Response) {
            try {
                $errResp = [System.Net.HttpWebResponse]$we.Response
                $code = [int]$errResp.StatusCode
                $s = $errResp.GetResponseStream()
                $r = New-Object System.IO.StreamReader($s, [System.Text.Encoding]::UTF8)
                $b = $r.ReadToEnd()
                $r.Close()
                $errResp.Close()
                return [PSCustomObject]@{
                    Reachable  = $true
                    StatusCode = $code
                    Body       = $b
                    Error      = $we.Message
                }
            } catch { }
        }
        return [PSCustomObject]@{
            Reachable  = $false
            StatusCode = 0
            Body       = ""
            Error      = $we.Message
        }
    } catch {
        return [PSCustomObject]@{
            Reachable  = $false
            StatusCode = 0
            Body       = ""
            Error      = $_.Exception.Message
        }
    }
}

function Test-TcpPortListening {
    param(
        [string]$TargetHost = "127.0.0.1",
        [int]$Port
    )
    $client = New-Object System.Net.Sockets.TcpClient
    try {
        $iar = $client.BeginConnect($TargetHost, $Port, $null, $null)
        $waitOk = $iar.AsyncWaitHandle.WaitOne(400, $false)
        if (-not $waitOk) {
            return $false
        }
        $client.EndConnect($iar)
        return $true
    } catch {
        return $false
    } finally {
        $client.Close()
    }
}

function Get-PortOwnerInfo {
    param([int]$Port)
    $pids = @()
    try {
        $conns = @(Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue)
        foreach ($c in $conns) {
            if ($c.OwningProcess -and ($pids -notcontains [int]$c.OwningProcess)) {
                $pids += [int]$c.OwningProcess
            }
        }
    } catch { }

    if ($pids.Count -eq 0) {
        try {
            $netstatOut = & netstat.exe -ano -p TCP 2>$null
            foreach ($line in $netstatOut) {
                if ($line -match "LISTENING" -and $line -match (":$Port\s")) {
                    $parts = ($line.Trim() -split '\s+')
                    if ($parts.Length -ge 5) {
                        $parsedPid = 0
                        if ([int]::TryParse($parts[$parts.Length - 1], [ref]$parsedPid) -and $parsedPid -gt 0) {
                            if ($pids -notcontains $parsedPid) {
                                $pids += $parsedPid
                            }
                        }
                    }
                }
            }
        } catch { }
    }

    $owners = @()
    foreach ($procId in $pids) {
        $name = "unknown"
        try {
            $p = Get-Process -Id $procId -ErrorAction SilentlyContinue
            if ($null -ne $p) { $name = $p.ProcessName }
        } catch { }
        $owners += [PSCustomObject]@{ Pid = $procId; Name = $name }
    }
    return $owners
}

function Test-HealthyPharmaApi {
    param([string]$BaseUrl)
    $probe = Invoke-HttpProbe -Url "$BaseUrl/api/ready" -TimeoutMs 2500
    if ($probe.Reachable -and $probe.StatusCode -eq 200 -and -not [string]::IsNullOrEmpty($probe.Body)) {
        try {
            $json = $probe.Body | ConvertFrom-Json
            if ($json.status -eq "ready" -and $json.service -eq "pharma-intelligence-api" -and $json.database -eq "connected") {
                return [PSCustomObject]@{ Healthy = $true; Details = $json; Probe = $probe }
            }
        } catch { }
    }
    return [PSCustomObject]@{ Healthy = $false; Details = $null; Probe = $probe }
}

function Resolve-PgBinDirectory {
    param([string]$ConfiguredDir)
    $candidates = New-Object System.Collections.Generic.List[string]
    if (-not [string]::IsNullOrWhiteSpace($ConfiguredDir)) {
        [void]$candidates.Add([Environment]::ExpandEnvironmentVariables($ConfiguredDir))
    }
    [void]$candidates.Add("C:\Program Files\PostgreSQL\18\bin")
    if (Test-Path -LiteralPath "C:\Program Files\PostgreSQL") {
        $dirs = @(Get-ChildItem -LiteralPath "C:\Program Files\PostgreSQL" -Directory -ErrorAction SilentlyContinue | Sort-Object Name -Descending)
        foreach ($d in $dirs) {
            $b = Join-Path $d.FullName "bin"
            if (-not $candidates.Contains($b)) { [void]$candidates.Add($b) }
        }
    }
    $pathPgCtl = Get-Command "pg_ctl.exe" -ErrorAction SilentlyContinue
    if ($null -ne $pathPgCtl -and -not [string]::IsNullOrEmpty($pathPgCtl.Source)) {
        $parent = Split-Path -Parent $pathPgCtl.Source
        if (-not $candidates.Contains($parent)) { [void]$candidates.Add($parent) }
    }

    foreach ($cand in $candidates) {
        if ((Test-Path -LiteralPath (Join-Path $cand "pg_ctl.exe")) -and (Test-Path -LiteralPath (Join-Path $cand "pg_isready.exe"))) {
            return $cand
        }
    }
    return ""
}

function Get-TailSnippet {
    param([string]$LogPath, [int]$Lines = 12)
    if (-not (Test-Path -LiteralPath $LogPath)) { return "" }
    try {
        $content = @(Get-Content -LiteralPath $LogPath -Tail $Lines -Encoding UTF8 -ErrorAction SilentlyContinue)
        if ($content.Count -eq 0) { return "" }
        return (Protect-SanitizedText ($content -join [Environment]::NewLine))
    } catch {
        return ""
    }
}

function Get-DescendantPids {
    param([int]$ParentPid)
    $descendants = New-Object System.Collections.Generic.List[int]
    if ($ParentPid -le 0) { return @() }
    try {
        $queue = New-Object System.Collections.Generic.Queue[int]
        $queue.Enqueue($ParentPid)
        while ($queue.Count -gt 0) {
            $cur = $queue.Dequeue()
            $children = @(Get-CimInstance -ClassName Win32_Process -Filter "ParentProcessId = $cur" -ErrorAction SilentlyContinue)
            foreach ($ch in $children) {
                $cid = [int]$ch.ProcessId
                if ($cid -gt 0 -and -not $descendants.Contains($cid)) {
                    [void]$descendants.Add($cid)
                    $queue.Enqueue($cid)
                }
            }
        }
    } catch { }
    return @($descendants)
}

function Stop-TrackedProcessTree {
    param(
        [System.Diagnostics.Process]$ProcessObj,
        [int]$ListenerPid = 0,
        [int]$BoundPort = 0,
        [string]$Label
    )
    $pidsToStop = New-Object System.Collections.Generic.List[int]

    # Collect descendant PIDs BEFORE terminating parent (critical for Windows .venv venvlauncher.exe stubs!)
    if ($null -ne $ProcessObj) {
        $parentPid = $ProcessObj.Id
        foreach ($dp in @(Get-DescendantPids -ParentPid $parentPid)) {
            if (-not $pidsToStop.Contains($dp)) { [void]$pidsToStop.Add($dp) }
        }
        if (-not $pidsToStop.Contains($parentPid)) { [void]$pidsToStop.Add($parentPid) }
    }
    if ($ListenerPid -gt 0 -and -not $pidsToStop.Contains($ListenerPid)) {
        [void]$pidsToStop.Add($ListenerPid)
    }

    if ($pidsToStop.Count -eq 0) { return }

    Write-LauncherLog -Level "INFO" -Message ("Stopping {0} (tracked PIDs: {1})..." -f $Label, ($pidsToStop -join ", "))

    # First attempt graceful close on tracked PIDs
    foreach ($tpid in $pidsToStop) {
        try {
            $p = Get-Process -Id $tpid -ErrorAction SilentlyContinue
            if ($null -ne $p) {
                [void]$p.CloseMainWindow()
            }
        } catch { }
    }
    Start-Sleep -Milliseconds 300

    # Terminate each tracked PID tree (children & listener first, then launcher stub)
    foreach ($tpid in $pidsToStop) {
        try {
            if (Get-Process -Id $tpid -ErrorAction SilentlyContinue) {
                $null = Invoke-NativeCommand -FilePath "taskkill.exe" -Arguments @("/PID", "$tpid", "/T", "/F") -TimeoutMs 5000
            }
        } catch { }
    }

    # Wait briefly until tracked PIDs exit and bound port is released
    $deadline = (Get-Date).AddSeconds(5)
    while ((Get-Date) -lt $deadline) {
        $anyAlive = $false
        foreach ($tpid in $pidsToStop) {
            if (Get-Process -Id $tpid -ErrorAction SilentlyContinue) {
                $anyAlive = $true
                break
            }
        }
        $portBusy = if ($BoundPort -gt 0) { Test-TcpPortListening -TargetHost "127.0.0.1" -Port $BoundPort } else { $false }
        if (-not $anyAlive -and -not $portBusy) { break }
        Start-Sleep -Milliseconds 150
    }
}

function Stop-ManagedServices {
    param(
        [switch]$IsRollback,
        [switch]$Silent
    )
    if ($script:ShutdownExecuted) { return }
    $script:ShutdownExecuted = $true

    if (-not $Silent) {
        Write-Host ""
        if ($IsRollback) {
            Write-WarnMsg "Rolling back partially started services..."
        } else {
            Write-Info "Stopping Pharma Intelligence System services..."
        }
    }

    if ($null -ne $script:FrontendProc -or $script:FrontendListenerPid -gt 0) {
        Stop-TrackedProcessTree -ProcessObj $script:FrontendProc -ListenerPid $script:FrontendListenerPid -BoundPort $script:ResolvedFrontendPort -Label "Frontend (Vite)"
        $script:FrontendProc = $null
        $script:FrontendListenerPid = 0
    }

    if ($null -ne $script:BackendProc -or $script:BackendListenerPid -gt 0) {
        Stop-TrackedProcessTree -ProcessObj $script:BackendProc -ListenerPid $script:BackendListenerPid -BoundPort $script:ResolvedBackendPort -Label "Backend (FastAPI)"
        $script:BackendProc = $null
        $script:BackendListenerPid = 0
    }

    if ($script:StartedPostgresByLauncher) {
        if ($IsRollback -or (-not $script:KeepPgEffective)) {
            $pgCtl = Join-Path $script:ResolvedPgBinDir "pg_ctl.exe"
            if (Test-Path -LiteralPath $pgCtl) {
                Write-LauncherLog -Level "INFO" -Message "Stopping launcher-managed PostgreSQL cluster at $($script:ResolvedPgDataDir)..."
                $stopRes = Invoke-NativeCommand -FilePath $pgCtl -Arguments @("stop", "-D", $script:ResolvedPgDataDir, "-m", "fast", "-w", "-t", "15") -TimeoutMs 20000
                if ($stopRes.ExitCode -eq 0) {
                    if (-not $Silent) { Write-Ok "PostgreSQL cluster stopped cleanly." }
                } else {
                    Write-LauncherLog -Level "WARN" -Message "pg_ctl stop returned $($stopRes.ExitCode): $($stopRes.StdErr)"
                }
            }
        } else {
            if (-not $Silent) { Write-Info "Keeping PostgreSQL running (-KeepPostgres)." }
        }
    } else {
        if (-not $Silent -and -not $IsRollback) {
            Write-Info "External PostgreSQL session preserved."
        }
    }

    if (Test-Path -LiteralPath $StateFile) {
        Remove-Item -LiteralPath $StateFile -Force -ErrorAction SilentlyContinue
    }

    if (-not $Silent -and -not $IsRollback) {
        Write-Ok "All managed services stopped cleanly."
    }
}

function Save-LauncherState {
    param(
        [int]$BackendPid,
        [int]$FrontendPid,
        [int]$BackendPortNum,
        [int]$FrontendPortNum
    )
    $state = [ordered]@{
        startedAt                 = (Get-Date).ToString("o")
        projectRoot               = $ProjectRoot
        launcherPid               = $PID
        backendPid                = $BackendPid
        backendListenerPid        = $script:BackendListenerPid
        frontendPid               = $FrontendPid
        frontendListenerPid       = $script:FrontendListenerPid
        backendPort               = $BackendPortNum
        frontendPort              = $FrontendPortNum
        pgHost                    = $script:ResolvedPgHost
        pgPort                    = $script:ResolvedPgPort
        pgDataDir                 = $script:ResolvedPgDataDir
        startedPostgresByLauncher = $script:StartedPostgresByLauncher
        logsDir                   = $LogsDir
    }
    try {
        ($state | ConvertTo-Json -Depth 4) | Set-Content -LiteralPath $StateFile -Encoding UTF8
    } catch { }
}

function Clean-StaleStateFile {
    if (-not (Test-Path -LiteralPath $StateFile)) { return }
    try {
        $prev = Get-Content -LiteralPath $StateFile -Raw -Encoding UTF8 | ConvertFrom-Json
        $alive = $false
        if ($prev.backendPid) {
            if (Get-Process -Id ([int]$prev.backendPid) -ErrorAction SilentlyContinue) { $alive = $true }
        }
        if ($prev.frontendPid) {
            if (Get-Process -Id ([int]$prev.frontendPid) -ErrorAction SilentlyContinue) { $alive = $true }
        }
        if (-not $alive) {
            Remove-Item -LiteralPath $StateFile -Force -ErrorAction SilentlyContinue
            Write-LauncherLog -Level "INFO" -Message "Cleaned stale launcher state file."
        }
    } catch {
        Remove-Item -LiteralPath $StateFile -Force -ErrorAction SilentlyContinue
    }
}

# ---------------------------------------------------------------------------
# 2. Load Configuration (CLI > Environment > .env > launcher.config.json)
# ---------------------------------------------------------------------------
$ResolvedConfigFile = if ([string]::IsNullOrWhiteSpace($ConfigFile)) { Join-Path $ProjectRoot "launcher.config.json" } else { $ConfigFile }
$cfg = $null
if (Test-Path -LiteralPath $ResolvedConfigFile) {
    try {
        $cfg = Get-Content -LiteralPath $ResolvedConfigFile -Raw -Encoding UTF8 | ConvertFrom-Json
    } catch {
        Write-FailMsg "Invalid JSON in launcher configuration file: $ResolvedConfigFile"
        exit 1
    }
}

$ResolvedEnvFile = if ([string]::IsNullOrWhiteSpace($EnvFile)) { Join-Path $ProjectRoot ".env" } else { $EnvFile }
$dotEnv = Parse-DotEnvFile -Path $ResolvedEnvFile

function Resolve-Setting {
    param([string]$CliVal, [string]$EnvVarName, [string]$DotEnvKey, $ConfigVal, [string]$Fallback)
    if (-not [string]::IsNullOrWhiteSpace($CliVal)) { return $CliVal }
    $envVal = [Environment]::GetEnvironmentVariable($EnvVarName)
    if (-not [string]::IsNullOrWhiteSpace($envVal)) { return $envVal }
    if ($dotEnv.ContainsKey($DotEnvKey) -and -not [string]::IsNullOrWhiteSpace($dotEnv[$DotEnvKey])) { return $dotEnv[$DotEnvKey] }
    if ($null -ne $ConfigVal -and -not [string]::IsNullOrWhiteSpace([string]$ConfigVal)) { return [string]$ConfigVal }
    return $Fallback
}

function Resolve-IntSetting {
    param([int]$CliVal, [string]$EnvVarName, [string]$DotEnvKey, $ConfigVal, [int]$Fallback)
    if ($CliVal -gt 0) { return $CliVal }
    $envVal = [Environment]::GetEnvironmentVariable($EnvVarName)
    $parsed = 0
    if (-not [string]::IsNullOrWhiteSpace($envVal) -and [int]::TryParse($envVal, [ref]$parsed) -and $parsed -gt 0) { return $parsed }
    if ($dotEnv.ContainsKey($DotEnvKey) -and [int]::TryParse($dotEnv[$DotEnvKey], [ref]$parsed) -and $parsed -gt 0) { return $parsed }
    if ($null -ne $ConfigVal -and [int]::TryParse([string]$ConfigVal, [ref]$parsed) -and $parsed -gt 0) { return $parsed }
    return $Fallback
}

$CfgPgBin       = Resolve-Setting -CliVal $PgBinDir -EnvVarName "PG_BIN_DIR" -DotEnvKey "PG_BIN_DIR" -ConfigVal $(if ($cfg) { $cfg.pgBinDir } else { $null }) -Fallback "C:\Program Files\PostgreSQL\18\bin"
$CfgPgDataRaw   = Resolve-Setting -CliVal $PgDataDir -EnvVarName "PG_DATA_DIR" -DotEnvKey "PG_DATA_DIR" -ConfigVal $(if ($cfg) { $cfg.pgDataDir } else { $null }) -Fallback "%USERPROFILE%\PostgreSQL\pharma-data"
$CfgPgHost      = Resolve-Setting -CliVal "" -EnvVarName "DB_HOST" -DotEnvKey "DB_HOST" -ConfigVal $(if ($cfg) { $cfg.pgHost } else { $null }) -Fallback "127.0.0.1"
if ($CfgPgHost -eq "localhost") { $CfgPgHostProbe = "127.0.0.1" } else { $CfgPgHostProbe = $CfgPgHost }
$CfgPgPort      = Resolve-IntSetting -CliVal 0 -EnvVarName "DB_PORT" -DotEnvKey "DB_PORT" -ConfigVal $(if ($cfg) { $cfg.pgPort } else { $null }) -Fallback 5432
$CfgBackendHost = Resolve-Setting -CliVal "" -EnvVarName "BACKEND_HOST" -DotEnvKey "BACKEND_HOST" -ConfigVal $(if ($cfg) { $cfg.backendHost } else { $null }) -Fallback "127.0.0.1"
$CfgBackendPort = Resolve-IntSetting -CliVal $BackendPort -EnvVarName "BACKEND_PORT" -DotEnvKey "BACKEND_PORT" -ConfigVal $(if ($cfg) { $cfg.backendPort } else { $null }) -Fallback 8000
$CfgFrontendHost = Resolve-Setting -CliVal "" -EnvVarName "FRONTEND_HOST" -DotEnvKey "FRONTEND_HOST" -ConfigVal $(if ($cfg) { $cfg.frontendHost } else { $null }) -Fallback "127.0.0.1"
$CfgFrontendPort = Resolve-IntSetting -CliVal $FrontendPort -EnvVarName "FRONTEND_PORT" -DotEnvKey "FRONTEND_PORT" -ConfigVal $(if ($cfg) { $cfg.frontendPort } else { $null }) -Fallback 5173
$CfgPgTimeout   = Resolve-IntSetting -CliVal $PgTimeoutSec -EnvVarName "PG_READY_TIMEOUT_SEC" -DotEnvKey "PG_READY_TIMEOUT_SEC" -ConfigVal $(if ($cfg) { $cfg.pgReadyTimeoutSec } else { $null }) -Fallback 30
$CfgBeTimeout   = Resolve-IntSetting -CliVal $BackendTimeoutSec -EnvVarName "BACKEND_READY_TIMEOUT_SEC" -DotEnvKey "BACKEND_READY_TIMEOUT_SEC" -ConfigVal $(if ($cfg) { $cfg.backendReadyTimeoutSec } else { $null }) -Fallback 60
$CfgFeTimeout   = Resolve-IntSetting -CliVal $FrontendTimeoutSec -EnvVarName "FRONTEND_READY_TIMEOUT_SEC" -DotEnvKey "FRONTEND_READY_TIMEOUT_SEC" -ConfigVal $(if ($cfg) { $cfg.frontendReadyTimeoutSec } else { $null }) -Fallback 45

$script:ResolvedPgBinDir = Resolve-PgBinDirectory -ConfiguredDir $CfgPgBin
$script:ResolvedPgDataDir = [Environment]::ExpandEnvironmentVariables($CfgPgDataRaw)
$script:ResolvedPgHost = $CfgPgHostProbe
$script:ResolvedPgPort = $CfgPgPort
$script:ResolvedBackendPort = $CfgBackendPort
$script:ResolvedFrontendPort = $CfgFrontendPort
$script:KeepPgEffective = $KeepPostgres.IsPresent -or ($null -ne $cfg -and $cfg.keepPostgresOnExit -eq $true)

$PythonExe = Join-Path $ProjectRoot ".venv\Scripts\python.exe"
$FrontendDir = Join-Path $ProjectRoot "frontend"
$ViteBinJs = Join-Path $FrontendDir "node_modules\vite\bin\vite.js"
$NodeCmd = Get-Command "node.exe" -ErrorAction SilentlyContinue
$NodeExe = if ($null -ne $NodeCmd) { $NodeCmd.Source } else { "" }
$NpmCmdObj = Get-Command "npm.cmd" -ErrorAction SilentlyContinue
$NpmCmd = if ($null -ne $NpmCmdObj) { $NpmCmdObj.Source } else { "" }

$BackendBaseUrl = "http://${CfgBackendHost}:${CfgBackendPort}"
$FrontendBaseUrl = "http://${CfgFrontendHost}:${CfgFrontendPort}"
$BrowserUrl = "http://localhost:${CfgFrontendPort}"

# ---------------------------------------------------------------------------
# Header
# ---------------------------------------------------------------------------
Write-Host ""
Write-Host "  ========================================================" -ForegroundColor Cyan
Write-Host "    PHARMA INTELLIGENCE SYSTEM" -ForegroundColor White
Write-Host "  ========================================================" -ForegroundColor Cyan
Write-LauncherLog -Level "INFO" -Message "=== Launcher invoked (PS $($PSVersionTable.PSVersion), Root=$ProjectRoot, Diagnostics=$Diagnostics, SmokeTest=$SmokeTest) ==="

# ---------------------------------------------------------------------------
# 3. Diagnostic Mode (-Diagnostics)
# ---------------------------------------------------------------------------
if ($Diagnostics) {
    $diagIssues = 0
    Write-Info "Running system diagnostics (read-only)..."
    Write-Host ("  PowerShell       : {0}" -f $PSVersionTable.PSVersion)
    Write-Host ("  Project Root     : {0}" -f $ProjectRoot)
    Write-Host ("  Config File      : {0}" -f $(if (Test-Path -LiteralPath $ResolvedConfigFile) { "Found" } else { "Default fallback" }))

    if (Test-Path -LiteralPath $ResolvedEnvFile) {
        $reqKeys = @("DB_HOST", "DB_PORT", "DB_NAME", "DB_USER", "DB_PASSWORD", "DB_APP_USER", "DB_APP_PASSWORD", "DB_ANALYST_USER", "DB_ANALYST_PASSWORD")
        $missingKeys = @($reqKeys | Where-Object { -not $dotEnv.ContainsKey($_) -or [string]::IsNullOrWhiteSpace($dotEnv[$_]) })
        if ($missingKeys.Count -eq 0) {
            Write-Ok ".env present with all 9 required database variables."
        } else {
            Write-FailMsg (".env missing required variables: " + ($missingKeys -join ", "))
            $diagIssues++
        }
    } else {
        Write-FailMsg ".env file not found at $ResolvedEnvFile"
        $diagIssues++
    }

    if (Test-Path -LiteralPath $PythonExe) {
        $pyCheck = Invoke-NativeCommand -FilePath $PythonExe -Arguments @("-c", "import sys, fastapi, uvicorn, sqlalchemy, psycopg2, dotenv, pandas; print(sys.version.split()[0])") -EnvironmentOverrides @{ "PYTHONPATH" = $ProjectRoot; "PHARMA_ENV_FILE" = $ResolvedEnvFile }
        if ($pyCheck.ExitCode -eq 0) {
            Write-Ok "Python .venv ready (Python $($pyCheck.StdOut))."
        } else {
            Write-FailMsg "Python .venv dependency check failed. Run: .\.venv\Scripts\pip install -r requirements.txt"
            $diagIssues++
        }
    } else {
        Write-FailMsg "Python virtual environment not found: $PythonExe"
        $diagIssues++
    }

    if (-not [string]::IsNullOrEmpty($NodeExe)) {
        $nodeVer = Invoke-NativeCommand -FilePath $NodeExe -Arguments @("-v")
        Write-Ok "Node.js ready ($($nodeVer.StdOut))."
    } else {
        Write-FailMsg "Node.js (node.exe) not found on PATH."
        $diagIssues++
    }

    if (Test-Path -LiteralPath $ViteBinJs) {
        Write-Ok "Frontend Vite package installed."
    } else {
        Write-WarnMsg "Frontend dependencies not installed yet (will auto-install on launch or run: npm --prefix frontend install)."
    }

    if (-not [string]::IsNullOrEmpty($script:ResolvedPgBinDir)) {
        Write-Ok "PostgreSQL binaries found: $($script:ResolvedPgBinDir)"
    } else {
        Write-FailMsg "PostgreSQL binaries (pg_ctl.exe / pg_isready.exe) not found."
        $diagIssues++
    }

    if (Test-Path -LiteralPath (Join-Path $script:ResolvedPgDataDir "PG_VERSION")) {
        $pgVer = (Get-Content -LiteralPath (Join-Path $script:ResolvedPgDataDir "PG_VERSION") -Raw).Trim()
        Write-Ok "PostgreSQL cluster found: $($script:ResolvedPgDataDir) (PG $pgVer)"
    } else {
        Write-FailMsg "PostgreSQL data directory missing or invalid: $($script:ResolvedPgDataDir)"
        $diagIssues++
    }

    $pgReadyCheck = $false
    if (-not [string]::IsNullOrEmpty($script:ResolvedPgBinDir)) {
        $isReadyExe = Join-Path $script:ResolvedPgBinDir "pg_isready.exe"
        $pgProbe = Invoke-NativeCommand -FilePath $isReadyExe -Arguments @("-h", $script:ResolvedPgHost, "-p", "$($script:ResolvedPgPort)")
        if ($pgProbe.ExitCode -eq 0) {
            $pgReadyCheck = $true
            Write-Ok "PostgreSQL listening on $($script:ResolvedPgHost):$($script:ResolvedPgPort)."
        } else {
            Write-WarnMsg "PostgreSQL is currently stopped on $($script:ResolvedPgHost):$($script:ResolvedPgPort) (launcher will auto-start it)."
        }
    }

    foreach ($pCheck in @(
        @{ Label = "Backend"; Port = $CfgBackendPort },
        @{ Label = "Frontend"; Port = $CfgFrontendPort }
    )) {
        if (Test-TcpPortListening -TargetHost "127.0.0.1" -Port $pCheck.Port) {
            $owners = @(Get-PortOwnerInfo -Port $pCheck.Port)
            $desc = ($owners | ForEach-Object { "$($_.Name) (PID $($_.Pid))" }) -join ", "
            Write-Info "$($pCheck.Label) port $($pCheck.Port) is IN USE by: $desc"
        } else {
            Write-Ok "$($pCheck.Label) port $($pCheck.Port) is available."
        }
    }

    if ($pgReadyCheck -and (Test-Path -LiteralPath $PythonExe) -and (Test-Path -LiteralPath $ResolvedEnvFile)) {
        $dbTest = Invoke-NativeCommand -FilePath $PythonExe -Arguments @("-c", "from src.database import check_connection, get_app_engine; info = check_connection(get_app_engine()); print(info['database_name'] + ' as ' + info['database_user'])") -EnvironmentOverrides @{ "PYTHONPATH" = $ProjectRoot; "PHARMA_ENV_FILE" = $ResolvedEnvFile }
        if ($dbTest.ExitCode -eq 0) {
            Write-Ok "Database app-role connectivity verified: $($dbTest.StdOut)"
        } else {
            Write-FailMsg "Database app-role connection failed. Verify .env credentials or run: python -m src.setup_roles"
            $diagIssues++
        }
    }

    Write-Host ("  Logs Directory   : {0}" -f $LogsDir)
    Write-Host ""
    if ($diagIssues -eq 0) {
        Write-Ok "Diagnostics passed with 0 blocking issues."
        exit 0
    } else {
        Write-FailMsg "Diagnostics found $diagIssues blocking issue(s). See details above."
        exit 1
    }
}

# ---------------------------------------------------------------------------
# 4. Stage 1/5 — Preflight Checks & Existing Instance / Port Governance
# ---------------------------------------------------------------------------
Clean-StaleStateFile
Write-Step -Tag "1/5" -Message "Checking local environment and configuration..." -Color "Cyan"

# 1a. Check for existing healthy Pharma Intelligence instance BEFORE starting duplicates
$beListening = Test-TcpPortListening -TargetHost $CfgBackendHost -Port $CfgBackendPort
$feListening = Test-TcpPortListening -TargetHost $CfgFrontendHost -Port $CfgFrontendPort

if ($beListening -and $feListening) {
    $beHealth = Test-HealthyPharmaApi -BaseUrl $BackendBaseUrl
    $feProxyHealth = Test-HealthyPharmaApi -BaseUrl $FrontendBaseUrl
    if ($beHealth.Healthy -and $feProxyHealth.Healthy) {
        Write-Ok "Pharma Intelligence System is already running and healthy."
        Write-Host ""
        Write-Host ("  Application URL : {0}" -f $BrowserUrl) -ForegroundColor Green
        Write-Host ("  API Docs        : {0}/docs" -f $BackendBaseUrl) -ForegroundColor Green
        Write-Host ""
        if (-not $NoBrowser -and -not $SmokeTest) {
            Start-Process $BrowserUrl
        }
        exit 0
    }
}

# 1b. Check port conflicts (never kill unrelated processes)
if ($beListening) {
    $owners = @(Get-PortOwnerInfo -Port $CfgBackendPort)
    $ownerText = if ($owners.Count -gt 0) { ($owners | ForEach-Object { "$($_.Name) (PID $($_.Pid))" }) -join ", " } else { "another process" }
    Write-FailMsg "Backend port $CfgBackendPort is already in use by $ownerText."
    Write-Host "         Close the conflicting application or start on another port:" -ForegroundColor Yellow
    Write-Host "         .\start.ps1 -BackendPort 8001" -ForegroundColor Yellow
    exit 1
}

if ($feListening) {
    $owners = @(Get-PortOwnerInfo -Port $CfgFrontendPort)
    $ownerText = if ($owners.Count -gt 0) { ($owners | ForEach-Object { "$($_.Name) (PID $($_.Pid))" }) -join ", " } else { "another process" }
    Write-FailMsg "Frontend port $CfgFrontendPort is already in use by $ownerText."
    Write-Host "         Close the conflicting application or start on another port:" -ForegroundColor Yellow
    Write-Host "         .\start.ps1 -FrontendPort 5174" -ForegroundColor Yellow
    exit 1
}

# 1c. Validate .env configuration (never expose secrets)
if (-not (Test-Path -LiteralPath $ResolvedEnvFile)) {
    Write-FailMsg "Configuration file (.env) not found at: $ResolvedEnvFile"
    Write-Host "         Copy .env.example to .env, configure PostgreSQL credentials, and run:" -ForegroundColor Yellow
    Write-Host "         .\.venv\Scripts\python.exe -m src.setup_roles" -ForegroundColor Yellow
    exit 1
}

$requiredEnvKeys = @("DB_HOST", "DB_PORT", "DB_NAME", "DB_USER", "DB_PASSWORD", "DB_APP_USER", "DB_APP_PASSWORD", "DB_ANALYST_USER", "DB_ANALYST_PASSWORD")
$missingEnvKeys = @($requiredEnvKeys | Where-Object { -not $dotEnv.ContainsKey($_) -or [string]::IsNullOrWhiteSpace($dotEnv[$_]) })
if ($missingEnvKeys.Count -gt 0) {
    Write-FailMsg ("Missing required settings in .env: " + ($missingEnvKeys -join ", "))
    Write-Host "         Check .env.example or run: .\.venv\Scripts\python.exe -m src.setup_roles" -ForegroundColor Yellow
    exit 1
}

# 1d. Validate Python .venv and core dependencies
if (-not (Test-Path -LiteralPath $PythonExe)) {
    Write-FailMsg "Python virtual environment (.venv) not found."
    Write-Host "         Run: python -m venv .venv; .\.venv\Scripts\python.exe -m pip install -r requirements.txt" -ForegroundColor Yellow
    exit 1
}

$pyPreflight = Invoke-NativeCommand `
    -FilePath $PythonExe `
    -Arguments @("-c", "import fastapi, uvicorn, sqlalchemy, psycopg2, dotenv, pandas; print('ok')") `
    -WorkingDirectory $ProjectRoot `
    -EnvironmentOverrides @{ "PYTHONPATH" = $ProjectRoot; "PYTHONUTF8" = "1"; "PHARMA_ENV_FILE" = $ResolvedEnvFile } `
    -TimeoutMs 15000

if ($pyPreflight.ExitCode -ne 0) {
    Write-LauncherLog -Level "ERROR" -Message "Python dependency check failed: $($pyPreflight.StdErr)"
    Write-FailMsg "Required Python packages are missing or broken in .venv."
    Write-Host "         Repair with: .\.venv\Scripts\python.exe -m pip install -r requirements.txt" -ForegroundColor Yellow
    Write-Host "         Diagnostic log: $LauncherLog" -ForegroundColor Gray
    exit 1
}

# 1e. Validate Node.js & Vite frontend dependencies
if ([string]::IsNullOrEmpty($NodeExe)) {
    Write-FailMsg "Node.js (node.exe) was not found. Install Node.js 20+ from https://nodejs.org/"
    exit 1
}

if (-not (Test-Path -LiteralPath $ViteBinJs)) {
    if ([string]::IsNullOrEmpty($NpmCmd)) {
        Write-FailMsg "Frontend packages are missing and npm.cmd was not found."
        exit 1
    }
    Write-Info "Installing frontend packages (first-time setup)..."
    $npmRes = Invoke-NativeCommand -FilePath $NpmCmd -Arguments @("--prefix", $FrontendDir, "install") -WorkingDirectory $ProjectRoot -TimeoutMs 180000
    if ($npmRes.ExitCode -ne 0 -or -not (Test-Path -LiteralPath $ViteBinJs)) {
        Write-LauncherLog -Level "ERROR" -Message "npm install failed: $($npmRes.StdErr)"
        Write-FailMsg "Could not install frontend packages. See log: $LauncherLog"
        exit 1
    }
}

Write-Ok "Environment preflight passed."

# ---------------------------------------------------------------------------
# 5. Stage 2/5 — PostgreSQL Lifecycle Management
# ---------------------------------------------------------------------------
Write-Step -Tag "2/5" -Message "Verifying PostgreSQL database..." -Color "Cyan"

$PgIsReadyExe = if (-not [string]::IsNullOrEmpty($script:ResolvedPgBinDir)) { Join-Path $script:ResolvedPgBinDir "pg_isready.exe" } else { "" }
$PgCtlExe     = if (-not [string]::IsNullOrEmpty($script:ResolvedPgBinDir)) { Join-Path $script:ResolvedPgBinDir "pg_ctl.exe" } else { "" }

$pgAlreadyUp = $false
if (-not [string]::IsNullOrEmpty($PgIsReadyExe) -and (Test-Path -LiteralPath $PgIsReadyExe)) {
    $probePg = Invoke-NativeCommand -FilePath $PgIsReadyExe -Arguments @("-h", $script:ResolvedPgHost, "-p", "$($script:ResolvedPgPort)") -TimeoutMs 5000
    if ($probePg.ExitCode -eq 0) {
        $pgAlreadyUp = $true
    }
} elseif (Test-TcpPortListening -TargetHost $script:ResolvedPgHost -Port $script:ResolvedPgPort) {
    $pgAlreadyUp = $true
}

if ($pgAlreadyUp) {
    $script:StartedPostgresByLauncher = $false
    Write-Ok "PostgreSQL is already running on $($script:ResolvedPgHost):$($script:ResolvedPgPort)."
} else {
    if ([string]::IsNullOrEmpty($PgCtlExe) -or -not (Test-Path -LiteralPath $PgCtlExe)) {
        Write-FailMsg "PostgreSQL is stopped and pg_ctl.exe could not be found."
        Write-Host "         Configure PG_BIN_DIR in launcher.config.json or start PostgreSQL manually." -ForegroundColor Yellow
        exit 1
    }

    if (-not (Test-Path -LiteralPath (Join-Path $script:ResolvedPgDataDir "PG_VERSION"))) {
        Write-FailMsg "Existing PostgreSQL data directory was not found at: $($script:ResolvedPgDataDir)"
        Write-Host "         Set pgDataDir in launcher.config.json (or -PgDataDir) to your existing cluster path." -ForegroundColor Yellow
        exit 1
    }

    Write-Info "Starting local PostgreSQL cluster ($($script:ResolvedPgDataDir))..."
    Write-LauncherLog -Level "INFO" -Message "Starting PostgreSQL via pg_ctl: bin=$($script:ResolvedPgBinDir) data=$($script:ResolvedPgDataDir) port=$($script:ResolvedPgPort)"

    # Launch pg_ctl WITHOUT redirecting pipes so the spawned postgres daemon never inherits pipe handles
    $pgStartArgs = Join-Win32Args @("start", "-D", $script:ResolvedPgDataDir, "-l", $PgLogFile, "-o", "-p $($script:ResolvedPgPort) -h localhost", "-w", "-t", "$CfgPgTimeout")
    $pgStartProc = Start-Process -FilePath $PgCtlExe -ArgumentList $pgStartArgs -WindowStyle Hidden -PassThru
    $null = $pgStartProc.WaitForExit(($CfgPgTimeout + 5) * 1000)

    $pgReady = $false
    $pgDeadline = (Get-Date).AddSeconds($CfgPgTimeout)
    while ((Get-Date) -lt $pgDeadline) {
        $chk = Invoke-NativeCommand -FilePath $PgIsReadyExe -Arguments @("-h", $script:ResolvedPgHost, "-p", "$($script:ResolvedPgPort)") -TimeoutMs 3000
        if ($chk.ExitCode -eq 0) {
            $pgReady = $true
            break
        }
        Start-Sleep -Milliseconds 350
    }

    if (-not $pgReady) {
        Write-FailMsg "PostgreSQL did not become ready on $($script:ResolvedPgHost):$($script:ResolvedPgPort) within ${CfgPgTimeout}s."
        Write-Host "         Inspect PostgreSQL log: $PgLogFile" -ForegroundColor Yellow
        exit 1
    }

    $script:StartedPostgresByLauncher = $true
    Write-Ok "PostgreSQL started and accepting connections."
}

# Verify real least-privilege application role connection (pharma_app_user)
$dbConnCheck = Invoke-NativeCommand `
    -FilePath $PythonExe `
    -Arguments @("-c", "from src.database import check_connection, get_app_engine; info = check_connection(get_app_engine()); print(info['database_name'] + '|' + info['database_user'] + '|' + info['postgresql_version'])") `
    -WorkingDirectory $ProjectRoot `
    -EnvironmentOverrides @{ "PYTHONPATH" = $ProjectRoot; "PYTHONUTF8" = "1"; "PHARMA_ENV_FILE" = $ResolvedEnvFile } `
    -TimeoutMs 15000

if ($dbConnCheck.ExitCode -ne 0) {
    Write-LauncherLog -Level "ERROR" -Message "App-role DB check failed: $($dbConnCheck.StdErr)"
    Write-FailMsg "Connected to PostgreSQL port, but application database login failed."
    Write-Host "         Verify .env credentials or run: .\.venv\Scripts\python.exe -m src.setup_roles" -ForegroundColor Yellow
    Write-Host "         Diagnostic log: $LauncherLog" -ForegroundColor Gray
    Stop-ManagedServices -IsRollback
    exit 1
}

$dbParts = $dbConnCheck.StdOut -split '\|'
if ($dbParts.Length -ge 3) {
    Write-Ok "Database verified: $($dbParts[0]) as $($dbParts[1]) (PostgreSQL $($dbParts[2]))."
} else {
    Write-Ok "Database connection verified."
}

# ---------------------------------------------------------------------------
# 6. Stage 3/5 — FastAPI Backend Lifecycle
# ---------------------------------------------------------------------------
Write-Step -Tag "3/5" -Message "Starting API server ($BackendBaseUrl)..." -Color "Cyan"

Remove-Item -LiteralPath $BackendOutLog, $BackendErrLog -Force -ErrorAction SilentlyContinue

$prevPyPath = $env:PYTHONPATH
$prevPyUtf8 = $env:PYTHONUTF8
$prevPyUnbuf = $env:PYTHONUNBUFFERED
$prevEnvFile = $env:PHARMA_ENV_FILE
$prevCors = $env:CORS_ORIGINS

try {
    $env:PYTHONPATH = $ProjectRoot
    $env:PYTHONUTF8 = "1"
    $env:PYTHONUNBUFFERED = "1"
    $env:PHARMA_ENV_FILE = $ResolvedEnvFile
    $corsList = "http://localhost:${CfgFrontendPort},http://127.0.0.1:${CfgFrontendPort},http://localhost:5173,http://127.0.0.1:5173"
    $env:CORS_ORIGINS = $corsList

    $beArgs = Join-Win32Args @("-m", "uvicorn", "backend.main:app", "--host", $CfgBackendHost, "--port", "$CfgBackendPort")
    $script:BackendProc = Start-Process `
        -FilePath $PythonExe `
        -ArgumentList $beArgs `
        -WorkingDirectory $ProjectRoot `
        -WindowStyle Hidden `
        -RedirectStandardOutput $BackendOutLog `
        -RedirectStandardError $BackendErrLog `
        -PassThru
} finally {
    $env:PYTHONPATH = $prevPyPath
    $env:PYTHONUTF8 = $prevPyUtf8
    $env:PYTHONUNBUFFERED = $prevPyUnbuf
    $env:PHARMA_ENV_FILE = $prevEnvFile
    $env:CORS_ORIGINS = $prevCors
}

$beReady = $false
$beSw = [System.Diagnostics.Stopwatch]::StartNew()
$beDeadline = (Get-Date).AddSeconds($CfgBeTimeout)
$bePrematureExit = $false
$beExitCode = 0

while ((Get-Date) -lt $beDeadline) {
    if ($script:BackendProc.HasExited) {
        $bePrematureExit = $true
        $beExitCode = $script:BackendProc.ExitCode
        break
    }
    $health = Test-HealthyPharmaApi -BaseUrl $BackendBaseUrl
    if ($health.Healthy) {
        $beReady = $true
        break
    }
    Start-Sleep -Milliseconds 250
}
$beSw.Stop()

if (-not $beReady) {
    if ($bePrematureExit) {
        Write-FailMsg "API server exited unexpectedly during startup (exit code $beExitCode)."
    } else {
        Write-FailMsg "API server did not become ready at $BackendBaseUrl/api/ready within ${CfgBeTimeout}s."
    }
    $errSnippet = Get-TailSnippet -LogPath $BackendErrLog -Lines 8
    if (-not [string]::IsNullOrEmpty($errSnippet)) {
        Write-LauncherLog -Level "ERROR" -Message "Backend stderr tail:`n$errSnippet"
    }
    Write-Host "         Frontend was NOT started because the API server is unavailable." -ForegroundColor Yellow
    Write-Host "         See diagnostic logs: $BackendErrLog" -ForegroundColor Gray
    Stop-ManagedServices -IsRollback
    exit 1
}

$beOwners = @(Get-PortOwnerInfo -Port $CfgBackendPort)
if ($beOwners.Count -gt 0) {
    $script:BackendListenerPid = [int]$beOwners[0].Pid
}
$beDisplayPid = if ($script:BackendListenerPid -gt 0) { $script:BackendListenerPid } else { $script:BackendProc.Id }
Write-Ok ("API server ready in {0:N1}s (PID {1})." -f ($beSw.ElapsedMilliseconds / 1000.0), $beDisplayPid)

# ---------------------------------------------------------------------------
# 7. Stage 4/5 — Frontend (Vite) Lifecycle & Proxied API Verification
# ---------------------------------------------------------------------------
Write-Step -Tag "4/5" -Message "Starting web interface ($FrontendBaseUrl)..." -Color "Cyan"

Remove-Item -LiteralPath $FrontendOutLog, $FrontendErrLog -Force -ErrorAction SilentlyContinue

$prevFeHost = $env:FRONTEND_HOST
$prevFePort = $env:FRONTEND_PORT
$prevApiTarget = $env:VITE_API_TARGET

try {
    $env:FRONTEND_HOST = $CfgFrontendHost
    $env:FRONTEND_PORT = "$CfgFrontendPort"
    $env:VITE_API_TARGET = $BackendBaseUrl

    # Launch Vite directly with Node.js — clean PID tracking, zero cmd.exe wrapper, strict port, no duplicate args
    $feArgs = Join-Win32Args @($ViteBinJs, "--host", $CfgFrontendHost, "--port", "$CfgFrontendPort", "--strictPort")
    $script:FrontendProc = Start-Process `
        -FilePath $NodeExe `
        -ArgumentList $feArgs `
        -WorkingDirectory $FrontendDir `
        -WindowStyle Hidden `
        -RedirectStandardOutput $FrontendOutLog `
        -RedirectStandardError $FrontendErrLog `
        -PassThru
} finally {
    $env:FRONTEND_HOST = $prevFeHost
    $env:FRONTEND_PORT = $prevFePort
    $env:VITE_API_TARGET = $prevApiTarget
}

$feReady = $false
$proxyReady = $false
$fePrematureExit = $false
$feExitCode = 0
$beDiedDuringFe = $false
$feSw = [System.Diagnostics.Stopwatch]::StartNew()
$feDeadline = (Get-Date).AddSeconds($CfgFeTimeout)

while ((Get-Date) -lt $feDeadline) {
    if ($script:FrontendProc.HasExited) {
        $fePrematureExit = $true
        $feExitCode = $script:FrontendProc.ExitCode
        break
    }
    if ($script:BackendProc.HasExited) {
        $beDiedDuringFe = $true
        break
    }

    $uiProbe = Invoke-HttpProbe -Url "$FrontendBaseUrl/" -TimeoutMs 2500
    if ($uiProbe.Reachable -and $uiProbe.StatusCode -eq 200) {
        $feReady = $true
        $proxyCheck = Test-HealthyPharmaApi -BaseUrl $FrontendBaseUrl
        if ($proxyCheck.Healthy) {
            $proxyReady = $true
            break
        }
    }
    Start-Sleep -Milliseconds 250
}
$feSw.Stop()

if (-not ($feReady -and $proxyReady)) {
    if ($beDiedDuringFe) {
        Write-FailMsg "API server stopped unexpectedly while starting the web interface."
    } elseif ($fePrematureExit) {
        Write-FailMsg "Web interface exited unexpectedly during startup (exit code $feExitCode)."
    } elseif ($feReady -and -not $proxyReady) {
        Write-FailMsg "Web interface started, but API proxy verification ($FrontendBaseUrl/api/ready) failed."
    } else {
        Write-FailMsg "Web interface did not become ready at $FrontendBaseUrl within ${CfgFeTimeout}s."
    }
    $feErrSnippet = Get-TailSnippet -LogPath $FrontendErrLog -Lines 8
    if (-not [string]::IsNullOrEmpty($feErrSnippet)) {
        Write-LauncherLog -Level "ERROR" -Message "Frontend stderr tail:`n$feErrSnippet"
    }
    Write-Host "         See diagnostic logs: $FrontendErrLog" -ForegroundColor Gray
    Stop-ManagedServices -IsRollback
    exit 1
}

$feOwners = @(Get-PortOwnerInfo -Port $CfgFrontendPort)
if ($feOwners.Count -gt 0) {
    $script:FrontendListenerPid = [int]$feOwners[0].Pid
}
$feDisplayPid = if ($script:FrontendListenerPid -gt 0) { $script:FrontendListenerPid } else { $script:FrontendProc.Id }
Write-Ok ("Web interface & API proxy ready in {0:N1}s (PID {1})." -f ($feSw.ElapsedMilliseconds / 1000.0), $feDisplayPid)

# ---------------------------------------------------------------------------
# 8. Stage 5/5 — Persist State, Optional Smoke Test, Open Browser & Lifecycle Loop
# ---------------------------------------------------------------------------
Save-LauncherState `
    -BackendPid $script:BackendProc.Id `
    -FrontendPid $script:FrontendProc.Id `
    -BackendPortNum $CfgBackendPort `
    -FrontendPortNum $CfgFrontendPort

Write-Step -Tag "5/5" -Message "Pharma Intelligence System is ready." -Color "Green"
Write-Host ""
Write-Host "  --------------------------------------------------------" -ForegroundColor DarkGray
Write-Host ("  Application URL  : {0}" -f $BrowserUrl) -ForegroundColor Green
Write-Host ("  API Health       : {0}/api/ready" -f $BackendBaseUrl) -ForegroundColor Gray
Write-Host ("  API Docs         : {0}/docs" -f $BackendBaseUrl) -ForegroundColor Gray
Write-Host ("  Logs Folder      : {0}" -f $LogsDir) -ForegroundColor Gray
Write-Host "  --------------------------------------------------------" -ForegroundColor DarkGray

if ($SmokeTest) {
    Write-Info "Running end-to-end proxied dashboard data verification..."
    $ovProbe = Invoke-HttpProbe -Url "$FrontendBaseUrl/api/overview?start_date=2024-12-01&end_date=2026-11-30&reference_date=2026-11-30" -TimeoutMs 10000
    $smokeOk = $false
    if ($ovProbe.Reachable -and $ovProbe.StatusCode -eq 200) {
        try {
            $ovJson = $ovProbe.Body | ConvertFrom-Json
            if ($ovJson.kpis.transaction_count -eq 50000 -and @($ovJson.categories).Count -eq 15) {
                Write-Ok "Proxied /api/overview verified: 50,000 sales, 15 categories, revenue $($ovJson.kpis.total_revenue)."
                $smokeOk = $true
            }
        } catch { }
    }
    Stop-ManagedServices
    if ($smokeOk) {
        exit 0
    } else {
        Write-FailMsg "Proxied /api/overview verification failed."
        exit 1
    }
}

if (-not $NoBrowser) {
    Start-Process $BrowserUrl
}

Write-Host ""
Write-Host "  Keep this window open while using the application." -ForegroundColor Yellow
Write-Host "  Press ENTER (or Ctrl+C) in this window to stop cleanly." -ForegroundColor Yellow
Write-Host ""

try {
    $isRedirected = $false
    try { $isRedirected = [Console]::IsInputRedirected } catch { $isRedirected = $true }

    if (-not [string]::IsNullOrWhiteSpace($StopSignalFile)) {
        while ($true) {
            if (Test-Path -LiteralPath $StopSignalFile) {
                Write-Info "Stop signal detected."
                break
            }
            if ($script:BackendProc.HasExited -or $script:FrontendProc.HasExited) {
                Write-WarnMsg "A managed server process terminated unexpectedly."
                break
            }
            Start-Sleep -Milliseconds 250
        }
    } elseif ($isRedirected) {
        $null = Read-Host "Running"
    } else {
        while ($true) {
            if ([Console]::KeyAvailable) {
                $key = [Console]::ReadKey($true)
                if ($key.Key -eq [System.ConsoleKey]::Enter -or $key.Key -eq [System.ConsoleKey]::Q) {
                    break
                }
            }
            if ($script:BackendProc.HasExited) {
                Write-FailMsg "API server stopped unexpectedly. See log: $BackendErrLog"
                break
            }
            if ($script:FrontendProc.HasExited) {
                Write-FailMsg "Web interface stopped unexpectedly. See log: $FrontendErrLog"
                break
            }
            Start-Sleep -Milliseconds 250
        }
    }
} finally {
    Stop-ManagedServices
}

exit 0
