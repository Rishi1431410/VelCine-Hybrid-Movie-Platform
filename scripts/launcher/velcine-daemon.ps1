param(
    [ValidateSet("Start", "Stop", "Restart", "Status", "Monitor")]
    [string]$Action = "Status",
    [string]$RootDir = ""
)

$ErrorActionPreference = "SilentlyContinue"
if (-not $RootDir) {
    $RootDir = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
}
$LogDir = Join-Path $RootDir "logs\launcher"
New-Item -ItemType Directory -Force -Path $LogDir | Out-Null

$StateFile = Join-Path $LogDir "state.json"
$ConfigFile = Join-Path $LogDir "config.json"
$SessionLog = Join-Path $LogDir "session-history.log"
$ErrorLog = Join-Path $LogDir "errors-history.log"

function Read-HostConfig {
    $default = [ordered]@{
        hostMode = "quick-tunnel"
        customHostUrl = ""
        tunnelNameOrToken = ""
        targetPort = 5173
    }
    if (-not (Test-Path $ConfigFile)) { return $default }
    try {
        $raw = Get-Content $ConfigFile -Raw -Encoding UTF8 | ConvertFrom-Json
        return [ordered]@{
            hostMode = if ($raw.hostMode) { [string]$raw.hostMode } else { "quick-tunnel" }
            customHostUrl = if ($raw.customHostUrl) { ([string]$raw.customHostUrl).Trim().TrimEnd("/") } else { "" }
            tunnelNameOrToken = if ($raw.tunnelNameOrToken) { ([string]$raw.tunnelNameOrToken).Trim() } else { "" }
            targetPort = if ($raw.targetPort) { [int]$raw.targetPort } else { 5173 }
        }
    } catch {
        return $default
    }
}

function Write-SessionLog([string]$Msg) {
    $ts = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")
    Add-Content -Path $SessionLog -Value "[$ts] $Msg" -Encoding UTF8
}

function Write-ErrorLog([string]$Service, [string]$Msg) {
    $ts = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")
    Add-Content -Path $ErrorLog -Value "[$ts] [$Service] $Msg" -Encoding UTF8
}

function Read-State {
    if (-not (Test-Path $StateFile)) { return $null }
    try {
        return (Get-Content $StateFile -Raw -Encoding UTF8 | ConvertFrom-Json)
    } catch {
        return $null
    }
}

function Save-State($Obj) {
    $Obj | ConvertTo-Json -Depth 6 | Set-Content -Path $StateFile -Encoding UTF8
}

function Test-PidAlive([int]$ProcId) {
    if ($ProcId -le 0) { return $false }
    return [bool](Get-Process -Id $ProcId -ErrorAction SilentlyContinue)
}

function Kill-ProcessTree([int]$ProcId) {
    if ($ProcId -le 0) { return }
    & taskkill.exe /PID $ProcId /T /F 2>$null | Out-Null
}

function Stop-AllServices {
    $st = Read-State
    if ($st) {
        if ($st.supervisorPid) { Kill-ProcessTree ([int]$st.supervisorPid) }
        if ($st.services) {
            foreach ($prop in $st.services.PSObject.Properties) {
                $svc = $prop.Value
                if ($svc -and $svc.pid) {
                    Kill-ProcessTree ([int]$svc.pid)
                }
            }
        }
    }
    # Clean any lingering tunnel or velcine port listeners
    Get-Process cloudflared -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue

    $stoppedState = [ordered]@{
        status = "STOPPED"
        desiredState = "STOPPED"
        globalUrl = ""
        localUrl = "http://localhost:5173/"
        stoppedAt = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")
        supervisorPid = $null
        services = @{}
    }
    Save-State $stoppedState
    Write-SessionLog "STOPPED all VelCine background services and Cloudflare tunnel."
}

function Start-NoWindowProc([string]$FilePath, [string]$Arguments) {
    $psi = New-Object System.Diagnostics.ProcessStartInfo
    $psi.FileName = $FilePath
    $psi.Arguments = $Arguments
    $psi.WorkingDirectory = $RootDir
    $psi.UseShellExecute = $false
    $psi.CreateNoWindow = $true
    $psi.WindowStyle = [System.Diagnostics.ProcessWindowStyle]::Hidden

    $proc = New-Object System.Diagnostics.Process
    $proc.StartInfo = $psi
    [void]$proc.Start()
    return $proc
}

function Launch-Hidden([string]$Name, [string]$FilePath, [string]$Arguments) {
    $outLog = Join-Path $LogDir "$Name.out.log"
    $errLog = Join-Path $LogDir "$Name.err.log"
    "" | Set-Content -Path $outLog -Encoding UTF8
    "" | Set-Content -Path $errLog -Encoding UTF8
    $wrapped = if ($FilePath -ieq "cmd.exe" -and $Arguments.StartsWith("/c ")) {
        $inner = $Arguments.Substring(3)
        "/c ($inner) > `"$outLog`" 2> `"$errLog`""
    } else {
        "/c `"`"$FilePath`" $Arguments`" > `"$outLog`" 2> `"$errLog`""
    }
    $proc = Start-NoWindowProc -FilePath "cmd.exe" -Arguments $wrapped
    return [ordered]@{
        name = $Name
        pid = $proc.Id
        outLog = $outLog
        errLog = $errLog
        startedAt = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")
    }
}

function Resolve-CloudflareUrl {
    $outLog = Join-Path $LogDir "tunnel.out.log"
    $errLog = Join-Path $LogDir "tunnel.err.log"
    $deadline = (Get-Date).AddSeconds(25)
    $foundUrl = ""
    while ((Get-Date) -lt $deadline) {
        if (-not $foundUrl) {
            foreach ($lf in @($errLog, $outLog)) {
                if (Test-Path $lf) {
                    $txt = Get-Content $lf -Raw -Encoding UTF8
                    if ($txt -match "https://[a-z0-9-]+\.trycloudflare\.com") {
                        $foundUrl = $Matches[0]
                        break
                    }
                }
            }
        }
        if ($foundUrl) {
            try {
                $r = Invoke-WebRequest -Uri $foundUrl -TimeoutSec 3 -UseBasicParsing
                if ($r.StatusCode -ge 200 -and $r.StatusCode -lt 500) {
                    return $foundUrl
                }
            } catch {
                # Wait briefly for trycloudflare.com edge DNS propagation
            }
        }
        Start-Sleep -Milliseconds 900
    }
    return $foundUrl
}

function Start-AllServices {
    $existing = Read-State
    if ($existing -and $existing.desiredState -eq "RUNNING" -and $existing.services) {
        $aliveCount = 0
        foreach ($prop in $existing.services.PSObject.Properties) {
            if (Test-PidAlive ([int]$prop.Value.pid)) { $aliveCount++ }
        }
        if ($aliveCount -ge 3) {
            Write-SessionLog "Services already running ($aliveCount active). Reusing existing state."
            return
        }
    }

    Stop-AllServices

    $cfg = Read-HostConfig
    $targetPort = if ($cfg.targetPort -gt 0) { $cfg.targetPort } else { 5173 }

    $bridgePort = 8080
    foreach ($cand in @(8080, 8081, 8082, 8083, 8088, 18080)) {
        $busy = Get-NetTCPConnection -LocalPort $cand -State Listen -ErrorAction SilentlyContinue
        if (-not $busy) {
            $bridgePort = $cand
            break
        }
    }
    $cacheDir = Join-Path $RootDir ".cache"
    New-Item -ItemType Directory -Force -Path $cacheDir | Out-Null
    [string]$bridgePort | Set-Content -Path (Join-Path $cacheDir "bridge-port") -Encoding ASCII

    $svcs = [ordered]@{}
    $svcs["bridge"] = Launch-Hidden "bridge" "cmd.exe" "/c set PORT=$bridgePort && npx --yes tsx services\moviebox-bridge\src\server.ts"
    $svcs["web"] = Launch-Hidden "web" "cmd.exe" "/c set BRIDGE_PORT=$bridgePort && pnpm --filter @velcine/web dev --host"
    $svcs["engine"] = Launch-Hidden "engine" "powershell.exe" "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"scripts\run_engine.ps1`""

    $pyExe = Join-Path $RootDir "services\ml-api\.venv\Scripts\python.exe"
    if (Test-Path $pyExe) {
        $svcs["ml"] = Launch-Hidden "ml" $pyExe "-m uvicorn src.main:app --port 8000 --app-dir services/ml-api"
    }

    $cfExe = "C:\Program Files (x86)\cloudflared\cloudflared.exe"
    if (-not (Test-Path $cfExe)) {
        $cmdCf = Get-Command cloudflared -ErrorAction SilentlyContinue
        if ($cmdCf) { $cfExe = $cmdCf.Source }
    }

    $globalUrl = ""
    if ($cfg.hostMode -eq "local-only") {
        $globalUrl = "http://localhost:$targetPort/"
    } elseif ($cfg.hostMode -eq "custom-url") {
        $globalUrl = if ($cfg.customHostUrl) { $cfg.customHostUrl } else { "http://localhost:$targetPort/" }
    } elseif ($cfg.hostMode -eq "named-tunnel") {
        if ((Test-Path $cfExe) -and $cfg.tunnelNameOrToken) {
            if ($cfg.tunnelNameOrToken.Length -gt 40 -and -not $cfg.tunnelNameOrToken.Contains(" ")) {
                $svcs["tunnel"] = Launch-Hidden "tunnel" $cfExe "tunnel --no-autoupdate run --token $($cfg.tunnelNameOrToken)"
            } else {
                $svcs["tunnel"] = Launch-Hidden "tunnel" $cfExe "tunnel --no-autoupdate run $($cfg.tunnelNameOrToken)"
            }
        }
        $globalUrl = if ($cfg.customHostUrl) { $cfg.customHostUrl } else { "(Named tunnel running - set Custom Host URL)" }
    } else {
        if (Test-Path $cfExe) {
            $svcs["tunnel"] = Launch-Hidden "tunnel" $cfExe "tunnel --url http://127.0.0.1:$targetPort --no-autoupdate"
            $globalUrl = Resolve-CloudflareUrl
        }
    }

    $supArgs = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$PSCommandPath`" -Action Monitor -RootDir `"$RootDir`""
    $supProc = Start-NoWindowProc -FilePath "powershell.exe" -Arguments $supArgs

    $stateObj = [ordered]@{
        status = if ($globalUrl) { "RUNNING" } else { "PARTIAL" }
        desiredState = "RUNNING"
        hostMode = $cfg.hostMode
        globalUrl = $globalUrl
        localUrl = "http://localhost:$targetPort/"
        startedAt = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")
        supervisorPid = $supProc.Id
        services = $svcs
    }
    Save-State $stateObj
    Write-SessionLog "STARTED VelCine stack [$($cfg.hostMode)] (Supervisor PID $($supProc.Id)). Global URL: $globalUrl"
}

function Run-MonitorLoop {
    while ($true) {
        Start-Sleep -Seconds 5
        $st = Read-State
        if (-not $st -or $st.desiredState -ne "RUNNING") { break }

        $deadList = @()
        $aliveCount = 0
        if ($st.services) {
            foreach ($prop in $st.services.PSObject.Properties) {
                $name = $prop.Name
                $svc = $prop.Value
                if (-not $svc -or -not $svc.pid) { continue }
                if (Test-PidAlive ([int]$svc.pid)) {
                    $aliveCount++
                } else {
                    $deadList += $name
                    if (-not $svc.crashLogged) {
                        $errTail = ""
                        if ($svc.errLog -and (Test-Path $svc.errLog)) {
                            $errTail = ((Get-Content $svc.errLog -Tail 5 -Encoding UTF8) -join " | ").Trim()
                        }
                        Write-ErrorLog $name "Process PID $($svc.pid) exited unexpectedly. Recent stderr: $errTail"
                        Write-SessionLog "CRASH DETECTED in [$name] (PID $($svc.pid)). Logged to errors-history.log."
                        $svc | Add-Member -NotePropertyName crashLogged -NotePropertyValue $true -Force
                    }
                }
            }
        }

        if (-not $st.globalUrl) {
            $errLog = Join-Path $LogDir "tunnel.err.log"
            if (Test-Path $errLog) {
                $txt = Get-Content $errLog -Raw -Encoding UTF8
                if ($txt -match "https://[a-z0-9-]+\.trycloudflare\.com") {
                    $st.globalUrl = $Matches[0]
                    Write-SessionLog "Captured Global URL: $($st.globalUrl)"
                }
            }
        }

        $st.status = if ($deadList.Count -eq 0 -and $aliveCount -gt 0) { "RUNNING" } elseif ($aliveCount -gt 0) { "PARTIAL" } else { "STOPPED" }
        $st.lastHeartbeat = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")
        Save-State $st
        if ($aliveCount -eq 0) { break }
    }
}

switch ($Action) {
    "Start"   { Start-AllServices }
    "Stop"    { Stop-AllServices }
    "Restart" { Stop-AllServices; Start-Sleep -Milliseconds 800; Start-AllServices }
    "Monitor" { Run-MonitorLoop }
    "Status"  {
        $st = Read-State
        if ($st) { $st | ConvertTo-Json -Depth 6 } else { '{"status":"STOPPED","globalUrl":"","localUrl":"http://localhost:5173/"}' }
    }
}
