<#
.SYNOPSIS
    Automated Windows PowerShell 5.1 Regression Suite for Pharma Intelligence System Launcher.
.DESCRIPTION
    Tests real start.ps1 and start.bat behavior under Windows PowerShell 5.1 across:
    AST syntax, diagnostics, missing/incomplete .env, backend/frontend port conflicts,
    backend & frontend failure rollbacks, different working directory, warm start + duplicate
    instance detection + external PG preservation, cold PostgreSQL start/stop/relaunch cycles,
    and log secret sanitization.
#>

param(
    [switch]$IncludeColdPostgresTest
)

$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$StartPs1 = Join-Path $ProjectRoot "start.ps1"
$StartBat = Join-Path $ProjectRoot "start.bat"
$LogsDir = Join-Path $ProjectRoot "logs"
$StateFile = Join-Path $ProjectRoot ".runtime\launcher-state.json"
$PgBin = "C:\Program Files\PostgreSQL\18\bin"
$PgCtl = Join-Path $PgBin "pg_ctl.exe"
$PgIsReady = Join-Path $PgBin "pg_isready.exe"
$PgData = Join-Path $HOME "PostgreSQL\pharma-data"

$results = New-Object System.Collections.Generic.List[object]

function Add-TestResult {
    param([string]$Name, [bool]$Passed, [string]$Detail)
    $status = if ($Passed) { "PASS" } else { "FAIL" }
    $color = if ($Passed) { "Green" } else { "Red" }
    Write-Host ("  [{0}] {1} -- {2}" -f $status, $Name, $Detail) -ForegroundColor $color
    [void]$results.Add([PSCustomObject]@{ Name = $Name; Passed = $Passed; Detail = $Detail })
}

function Test-PortOpen {
    param([int]$Port)
    $c = New-Object System.Net.Sockets.TcpClient
    try {
        $iar = $c.BeginConnect("127.0.0.1", $Port, $null, $null)
        if (-not $iar.AsyncWaitHandle.WaitOne(300, $false)) { return $false }
        $c.EndConnect($iar)
        return $true
    } catch {
        return $false
    } finally {
        $c.Close()
    }
}

function Run-CmdCapture {
    param(
        [string]$FilePath,
        [string]$Arguments,
        [string]$WorkingDirectory = $ProjectRoot,
        [int]$TimeoutMs = 90000
    )
    $psi = New-Object System.Diagnostics.ProcessStartInfo
    $psi.FileName = $FilePath
    $psi.Arguments = $Arguments
    $psi.WorkingDirectory = $WorkingDirectory
    $psi.UseShellExecute = $false
    $psi.CreateNoWindow = $true
    $psi.RedirectStandardOutput = $true
    $psi.RedirectStandardError = $true
    $psi.StandardOutputEncoding = New-Object System.Text.UTF8Encoding($false)
    $psi.StandardErrorEncoding = New-Object System.Text.UTF8Encoding($false)

    $p = New-Object System.Diagnostics.Process
    $p.StartInfo = $psi
    try {
        [void]$p.Start()
        $outTask = $p.StandardOutput.ReadToEndAsync()
        $errTask = $p.StandardError.ReadToEndAsync()
        if (-not $p.WaitForExit($TimeoutMs)) {
            try { $p.Kill() } catch { }
            return [PSCustomObject]@{ ExitCode = -1; Out = ""; Err = "TIMEOUT" }
        }
        $p.WaitForExit()
        $null = [System.Threading.Tasks.Task]::WaitAll(@($outTask, $errTask), 3000)
        return [PSCustomObject]@{
            ExitCode = $p.ExitCode
            Out      = if ($outTask.IsCompleted) { $outTask.Result } else { "" }
            Err      = if ($errTask.IsCompleted) { $errTask.Result } else { "" }
        }
    } finally {
        $p.Dispose()
    }
}

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "  WINDOWS LAUNCHER REGRESSION SUITE (PowerShell $($PSVersionTable.PSVersion))" -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan

# T01: PS 5.1 AST Parse
$errs = $null; $toks = $null
$null = [System.Management.Automation.Language.Parser]::ParseFile($StartPs1, [ref]$toks, [ref]$errs)
Add-TestResult "T01_PS51_AST_Syntax" ($errs.Count -eq 0) "Parse errors: $($errs.Count)"

# T02: Diagnostics Mode
$r2 = Run-CmdCapture -FilePath "powershell.exe" -Arguments "-NoProfile -ExecutionPolicy Bypass -File `"$StartPs1`" -Diagnostics"
$ok2 = ($r2.ExitCode -eq 0) -and ($r2.Out -match "Diagnostics passed with 0 blocking issues")
Add-TestResult "T02_Diagnostics_Mode" $ok2 "Exit=$($r2.ExitCode)"

# T03: Missing .env file via start.bat (proper cmd.exe /c outer quotes)
$missingEnv = Join-Path $env:TEMP "pharma_nonexistent_env_$(Get-Random).env"
$r3 = Run-CmdCapture -FilePath "cmd.exe" -Arguments "/c `"`"$StartBat`" -NoBrowser -EnvFile `"$missingEnv`" -BackendPort 8091 -FrontendPort 5191`""
$ok3 = ($r3.ExitCode -ne 0) -and ($r3.Out -match "not found") -and (-not (Test-PortOpen 8091)) -and (-not (Test-PortOpen 5191))
Add-TestResult "T03_Missing_Env_File" $ok3 "Exit=$($r3.ExitCode), no servers started"

# T04: Incomplete .env file (missing DB_APP_PASSWORD)
$badEnv = Join-Path $env:TEMP "pharma_bad_env_$(Get-Random).env"
Set-Content -LiteralPath $badEnv -Value "DB_HOST=localhost`nDB_PORT=5432`nDB_NAME=pharma_intelligence`nDB_USER=postgres`nDB_PASSWORD=DummySecretValue999`nDB_APP_USER=pharma_app_user" -Encoding UTF8
try {
    $r4 = Run-CmdCapture -FilePath "cmd.exe" -Arguments "/c `"`"$StartBat`" -NoBrowser -EnvFile `"$badEnv`" -BackendPort 8091 -FrontendPort 5191`""
    $leaked = ($r4.Out -match "DummySecretValue999") -or ($r4.Err -match "DummySecretValue999")
    $ok4 = ($r4.ExitCode -ne 0) -and ($r4.Out -match "DB_APP_PASSWORD") -and (-not $leaked)
    Add-TestResult "T04_Incomplete_Env_No_Leak" $ok4 "Exit=$($r4.ExitCode), secretLeaked=$leaked"
} finally {
    Remove-Item -LiteralPath $badEnv -Force -ErrorAction SilentlyContinue
}

# T05: Backend Port Conflict (must not kill unrelated listener or start frontend)
$beListener = New-Object System.Net.Sockets.TcpListener([System.Net.IPAddress]::Loopback, 8091)
$beListener.Start()
try {
    $r5 = Run-CmdCapture -FilePath "powershell.exe" -Arguments "-NoProfile -ExecutionPolicy Bypass -File `"$StartPs1`" -NoBrowser -BackendPort 8091 -FrontendPort 5191"
    $stillAlive = Test-PortOpen 8091
    $feNeverStarted = -not (Test-PortOpen 5191)
    $ok5 = ($r5.ExitCode -ne 0) -and ($r5.Out -match "already in use") -and $stillAlive -and $feNeverStarted
    Add-TestResult "T05_Backend_Port_Conflict" $ok5 "Exit=$($r5.ExitCode), listenerPreserved=$stillAlive, feBlocked=$feNeverStarted"
} finally {
    $beListener.Stop()
}

# T06: Frontend Port Conflict (must not kill unrelated listener or start backend)
$feListener = New-Object System.Net.Sockets.TcpListener([System.Net.IPAddress]::Loopback, 5192)
$feListener.Start()
try {
    $r6 = Run-CmdCapture -FilePath "powershell.exe" -Arguments "-NoProfile -ExecutionPolicy Bypass -File `"$StartPs1`" -NoBrowser -BackendPort 8092 -FrontendPort 5192"
    $stillAlive = Test-PortOpen 5192
    $beNeverStarted = -not (Test-PortOpen 8092)
    $ok6 = ($r6.ExitCode -ne 0) -and ($r6.Out -match "already in use") -and $stillAlive -and $beNeverStarted
    Add-TestResult "T06_Frontend_Port_Conflict" $ok6 "Exit=$($r6.ExitCode), listenerPreserved=$stillAlive, beBlocked=$beNeverStarted"
} finally {
    $feListener.Stop()
}

# T07: Backend DB auth failure + Backend startup timeout rollback
$wrongPwEnv = Join-Path $env:TEMP "pharma_wrongpw_$(Get-Random).env"
Set-Content -LiteralPath $wrongPwEnv -Value "DB_HOST=localhost`nDB_PORT=5432`nDB_NAME=pharma_intelligence`nDB_USER=postgres`nDB_PASSWORD=WrongAdminSecret123`nDB_APP_USER=pharma_app_user`nDB_APP_PASSWORD=WrongAppSecret123`nDB_ANALYST_USER=pharma_analyst_user`nDB_ANALYST_PASSWORD=WrongAnaSecret123" -Encoding UTF8
try {
    $r7a = Run-CmdCapture -FilePath "powershell.exe" -Arguments "-NoProfile -ExecutionPolicy Bypass -File `"$StartPs1`" -NoBrowser -EnvFile `"$wrongPwEnv`" -BackendPort 8093 -FrontendPort 5193"
    $leaked7 = ($r7a.Out -match "WrongAppSecret123") -or ($r7a.Err -match "WrongAppSecret123")
    $ok7a = ($r7a.ExitCode -ne 0) -and ($r7a.Out -match "login failed") -and (-not $leaked7) -and (-not (Test-PortOpen 8093)) -and (-not (Test-PortOpen 5193))
    Add-TestResult "T07a_Bad_DB_Credentials_No_Leak" $ok7a "Exit=$($r7a.ExitCode), secretLeaked=$leaked7"
} finally {
    Remove-Item -LiteralPath $wrongPwEnv -Force -ErrorAction SilentlyContinue
}

# T07b: Backend delayed readiness timeout -> frontend NOT started + backend rolled back
$r7b = Run-CmdCapture -FilePath "powershell.exe" -Arguments "-NoProfile -ExecutionPolicy Bypass -File `"$StartPs1`" -NoBrowser -BackendPort 8094 -FrontendPort 5194 -BackendTimeoutSec 1"
Start-Sleep -Milliseconds 500
$beCleaned = -not (Test-PortOpen 8094)
$feSkipped = -not (Test-PortOpen 5194)
$ok7b = ($r7b.ExitCode -ne 0) -and ($r7b.Out -match "Frontend was NOT started") -and $beCleaned -and $feSkipped
Add-TestResult "T07b_Backend_Timeout_Rollback" $ok7b "Exit=$($r7b.ExitCode), beCleaned=$beCleaned, feSkipped=$feSkipped"

# T08: Frontend startup failure rollback -> both frontend & already-started backend rolled back
$r8 = Run-CmdCapture -FilePath "powershell.exe" -Arguments "-NoProfile -ExecutionPolicy Bypass -File `"$StartPs1`" -NoBrowser -BackendPort 8095 -FrontendPort 5195 -FrontendTimeoutSec 1"
Start-Sleep -Milliseconds 500
$beRolledBack = -not (Test-PortOpen 8095)
$feRolledBack = -not (Test-PortOpen 5195)
$ok8 = ($r8.ExitCode -ne 0) -and ($r8.Out -match "Rolling back") -and $beRolledBack -and $feRolledBack
Add-TestResult "T08_Frontend_Failure_Rollback" $ok8 "Exit=$($r8.ExitCode), beRolledBack=$beRolledBack, feRolledBack=$feRolledBack"

# T09: Launch via start.bat from a DIFFERENT working directory ($env:TEMP)
$r9 = Run-CmdCapture -FilePath "cmd.exe" -Arguments "/c `"`"$StartBat`" -SmokeTest -NoBrowser -BackendPort 8096 -FrontendPort 5196`"" -WorkingDirectory $env:TEMP -TimeoutMs 120000
Start-Sleep -Milliseconds 400
$ok9 = ($r9.ExitCode -eq 0) -and ($r9.Out -match "50,000 sales") -and (-not (Test-PortOpen 8096)) -and (-not (Test-PortOpen 5196))
Add-TestResult "T09_Different_CWD_SmokeTest" $ok9 "Exit=$($r9.ExitCode), CWD=$($env:TEMP)"

# T10: Warm start + Duplicate healthy instance detection + Graceful shutdown + External PG preserved
$stopFlag = Join-Path $env:TEMP "pharma_stop_t10_$(Get-Random).flag"
Remove-Item -LiteralPath $stopFlag -Force -ErrorAction SilentlyContinue
$inst1 = Start-Process -FilePath "cmd.exe" -ArgumentList "/c `"`"$StartBat`" -NoBrowser -StopSignalFile `"$stopFlag`"`"" -WorkingDirectory $ProjectRoot -WindowStyle Hidden -PassThru
try {
    $up = $false
    $deadline = (Get-Date).AddSeconds(60)
    while ((Get-Date) -lt $deadline) {
        if ($inst1.HasExited) { break }
        if ((Test-Path -LiteralPath $StateFile) -and (Test-PortOpen 8000) -and (Test-PortOpen 5173)) {
            $up = $true
            break
        }
        Start-Sleep -Milliseconds 300
    }
    $stateBefore = if ($up) { Get-Content -LiteralPath $StateFile -Raw | ConvertFrom-Json } else { $null }

    # Attempt duplicate startup while Instance #1 is healthy
    $rDup = Run-CmdCapture -FilePath "cmd.exe" -Arguments "/c `"`"$StartBat`" -NoBrowser`"" -TimeoutMs 25000
    $dupDetected = ($rDup.ExitCode -eq 0) -and ($rDup.Out -match "already running and healthy")
    $samePids = ($null -ne $stateBefore) -and ($null -ne (Get-Process -Id ([int]$stateBefore.backendListenerPid) -ErrorAction SilentlyContinue)) -and ($null -ne (Get-Process -Id ([int]$stateBefore.frontendListenerPid) -ErrorAction SilentlyContinue))

    # Trigger graceful shutdown on Instance #1
    Set-Content -LiteralPath $stopFlag -Value "stop" -Encoding UTF8
    $null = $inst1.WaitForExit(25000)
    Start-Sleep -Milliseconds 600
    $portsReleased = (-not (Test-PortOpen 8000)) -and (-not (Test-PortOpen 5173))
    $stateCleared = -not (Test-Path -LiteralPath $StateFile)
    $pgStillUp = (Run-CmdCapture -FilePath $PgIsReady -Arguments "-h 127.0.0.1 -p 5432").ExitCode -eq 0

    $ok10 = $up -and $dupDetected -and $samePids -and $portsReleased -and $stateCleared -and $pgStillUp
    Add-TestResult "T10_Warm_Duplicate_Shutdown_PreservePG" $ok10 "up=$up, dupOk=$dupDetected, samePids=$samePids, released=$portsReleased, stateCleared=$stateCleared, extPgPreserved=$pgStillUp"
} finally {
    if (-not $inst1.HasExited) { try { $inst1.Kill() } catch { } }
    Remove-Item -LiteralPath $stopFlag -Force -ErrorAction SilentlyContinue
}

# T11: Cold Start (PostgreSQL initially STOPPED) -> Graceful Shutdown -> Relaunch Cycle 2
if ($IncludeColdPostgresTest) {
    Write-Host "  [INFO] Stopping PostgreSQL cluster cleanly to test TRUE COLD START..." -ForegroundColor Yellow
    $null = Run-CmdCapture -FilePath $PgCtl -Arguments "stop -D `"$PgData`" -m fast -w -t 15"
    Start-Sleep -Milliseconds 600
    $coldVerified = (Run-CmdCapture -FilePath $PgIsReady -Arguments "-h 127.0.0.1 -p 5432").ExitCode -ne 0

    # Cycle 1: True cold start via start.bat -> verify proxied 50,000 sales -> graceful stop including launcher-started PG
    $rCold1 = Run-CmdCapture -FilePath "cmd.exe" -Arguments "/c `"`"$StartBat`" -SmokeTest -NoBrowser`"" -TimeoutMs 120000
    Start-Sleep -Milliseconds 600
    $c1StoppedAll = (-not (Test-PortOpen 8000)) -and (-not (Test-PortOpen 5173)) -and ((Run-CmdCapture -FilePath $PgIsReady -Arguments "-h 127.0.0.1 -p 5432").ExitCode -ne 0)
    $ok11a = $coldVerified -and ($rCold1.ExitCode -eq 0) -and ($rCold1.Out -match "Starting local PostgreSQL cluster") -and ($rCold1.Out -match "50,000 sales") -and $c1StoppedAll
    Add-TestResult "T11a_Cold_Start_Cycle1_Full_Shutdown" $ok11a "coldBefore=$coldVerified, Exit=$($rCold1.ExitCode), stoppedAll=$c1StoppedAll"

    # Cycle 2: Relaunch from cold state via start.bat with -KeepPostgres -> verify 50,000 sales -> PG stays warm
    $rCold2 = Run-CmdCapture -FilePath "cmd.exe" -Arguments "/c `"`"$StartBat`" -SmokeTest -NoBrowser -KeepPostgres`"" -TimeoutMs 120000
    Start-Sleep -Milliseconds 600
    $c2PortsClean = (-not (Test-PortOpen 8000)) -and (-not (Test-PortOpen 5173))
    $c2PgWarm = (Run-CmdCapture -FilePath $PgIsReady -Arguments "-h 127.0.0.1 -p 5432").ExitCode -eq 0
    $ok11b = ($rCold2.ExitCode -eq 0) -and ($rCold2.Out -match "Starting local PostgreSQL cluster") -and ($rCold2.Out -match "50,000 sales") -and $c2PortsClean -and $c2PgWarm
    Add-TestResult "T11b_Cold_Relaunch_Cycle2_KeepPG" $ok11b "Exit=$($rCold2.ExitCode), portsClean=$c2PortsClean, pgKeptWarm=$c2PgWarm"
}

# T12: Log Secret Sanitization Audit (zero .env passwords in any log file)
$envPath = Join-Path $ProjectRoot ".env"
$secrets = @()
if (Test-Path -LiteralPath $envPath) {
    foreach ($line in (Get-Content -LiteralPath $envPath -Encoding UTF8)) {
        if ($line -match '^\s*(DB_PASSWORD|DB_APP_PASSWORD|DB_ANALYST_PASSWORD)\s*=\s*(.+)$') {
            $v = $Matches[2].Trim().Trim('"').Trim("'")
            if ($v.Length -ge 3) { $secrets += $v }
        }
    }
}
$secretFound = $false
$econnFound = $false
foreach ($lf in @(Get-ChildItem -LiteralPath $LogsDir -Filter "*.log" -ErrorAction SilentlyContinue)) {
    $txt = Get-Content -LiteralPath $lf.FullName -Raw -Encoding UTF8 -ErrorAction SilentlyContinue
    if ([string]::IsNullOrEmpty($txt)) { continue }
    foreach ($s in $secrets) {
        if ($txt.Contains($s)) { $secretFound = $true }
    }
    if ($lf.Name -eq "frontend.stderr.log" -and $txt -match "ECONNREFUSED") {
        $econnFound = $true
    }
}
Add-TestResult "T12_Log_Sanitization_And_Zero_ECONNREFUSED" ((-not $secretFound) -and (-not $econnFound)) "secretLeaked=$secretFound, frontendProxyEconnRefused=$econnFound"

Write-Host ""
$passedCnt = @($results | Where-Object { $_.Passed }).Count
$totalCnt = $results.Count
Write-Host ("SUMMARY: {0}/{1} launcher regression tests passed." -f $passedCnt, $totalCnt) -ForegroundColor $(if ($passedCnt -eq $totalCnt) { "Green" } else { "Red" })
if ($passedCnt -ne $totalCnt) { exit 1 }
exit 0
