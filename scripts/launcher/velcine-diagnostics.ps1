param(
    [switch]$Full,
    [string]$RootDir = ""
)

$ErrorActionPreference = "SilentlyContinue"
if (-not $RootDir) {
    $RootDir = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
}
$LogDir = Join-Path $RootDir "logs\launcher"
New-Item -ItemType Directory -Force -Path $LogDir | Out-Null

$DiagFile = Join-Path $LogDir "diagnostics.json"
$SessionLog = Join-Path $LogDir "session-history.log"
$ErrorLog = Join-Path $LogDir "errors-history.log"
$EnvFile = Join-Path $RootDir ".env"

function Write-SessionEntry([string]$Msg) {
    $ts = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")
    Add-Content -Path $SessionLog -Value "[$ts] [DIAG] $Msg" -Encoding UTF8
}

function Write-ErrorEntry([string]$Source, [string]$Detail) {
    $ts = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")
    Add-Content -Path $ErrorLog -Value "[$ts] [$Source] $Detail" -Encoding UTF8
}

# 1. Parse .env safely (NEVER output or store raw secret values)
$envMap = @{}
if (Test-Path $EnvFile) {
    foreach ($line in (Get-Content $EnvFile -Encoding UTF8)) {
        $trim = $line.Trim()
        if (-not $trim -or $trim.StartsWith("#")) { continue }
        $idx = $trim.IndexOf("=")
        if ($idx -gt 0) {
            $k = $trim.Substring(0, $idx).Trim()
            $v = $trim.Substring($idx + 1).Trim().Trim('"').Trim("'")
            $envMap[$k] = $v
        }
    }
}

function Test-KeyStatus([string]$Name, [bool]$Required) {
    $val = $envMap[$Name]
    if (-not $val) { $val = [Environment]::GetEnvironmentVariable($Name) }
    if (-not $val -or $val.Trim() -eq "") {
        return [ordered]@{
            name = $Name
            required = $Required
            status = if ($Required) { "FAIL" } else { "MISSING" }
            detail = if ($Required) { "Missing required key" } else { "Optional key not set" }
        }
    }
    $lower = $val.Trim().ToLower()
    if ($lower.StartsWith("your-") -or $lower.StartsWith("change-me") -or $lower.Contains("placeholder") -or $lower -eq "changeme") {
        return [ordered]@{
            name = $Name
            required = $Required
            status = if ($Required) { "FAIL" } else { "PLACEHOLDER" }
            detail = "Still set to template placeholder"
        }
    }
    return [ordered]@{
        name = $Name
        required = $Required
        status = "OK"
        detail = "Configured ($($val.Trim().Length) chars)"
    }
}

$keySpecs = @(
    @{ Name = "TMDB_API_KEY"; Required = $true },
    @{ Name = "VELCINE_ADMIN_EMAIL"; Required = $true },
    @{ Name = "VELCINE_ADMIN_PASSWORD"; Required = $true },
    @{ Name = "VELCINE_JWT_SECRET"; Required = $true },
    @{ Name = "BANGUMI_ACCESS_TOKEN"; Required = $false },
    @{ Name = "GEMINI_API_KEY"; Required = $false },
    @{ Name = "SUPABASE_URL"; Required = $false },
    @{ Name = "SUPABASE_SERVICE_ROLE_KEY"; Required = $false },
    @{ Name = "EPG_XMLTV_URL"; Required = $false },
    @{ Name = "GOOGLE_OAUTH_CLIENT_ID"; Required = $false }
)
$apiKeys = @()
foreach ($spec in $keySpecs) {
    $apiKeys += Test-KeyStatus -Name $spec.Name -Required $spec.Required
}

# 2. Local Service Health Probes
function Test-LocalEndpoint([string]$Id, [string]$Label, [string]$Url) {
    $sw = [System.Diagnostics.Stopwatch]::StartNew()
    try {
        $resp = Invoke-WebRequest -Uri $Url -TimeoutSec 3 -UseBasicParsing
        $sw.Stop()
        return [ordered]@{
            id = $Id
            name = $Label
            url = $Url
            status = if ($resp.StatusCode -ge 200 -and $resp.StatusCode -lt 400) { "OK" } else { "WARN" }
            httpCode = [int]$resp.StatusCode
            latencyMs = [int]$sw.ElapsedMilliseconds
            error = $null
        }
    } catch {
        $sw.Stop()
        return [ordered]@{
            id = $Id
            name = $Label
            url = $Url
            status = "FAIL"
            httpCode = 0
            latencyMs = [int]$sw.ElapsedMilliseconds
            error = $_.Exception.Message
        }
    }
}

$localServices = @(
    (Test-LocalEndpoint "web" "Web Frontend (:5173)" "http://127.0.0.1:5173/"),
    (Test-LocalEndpoint "bridge" "Express Bridge (:8080)" "http://127.0.0.1:8080/api/health"),
    (Test-LocalEndpoint "engine" "Rust Media Engine (:8787)" "http://127.0.0.1:8787/health"),
    (Test-LocalEndpoint "ml" "Python ML API (:8000)" "http://127.0.0.1:8000/health")
)

# 3. Upstream API Connectivity Probes (safe, non-leaking)
$upstreamApis = @()
$tmdbKey = $envMap["TMDB_API_KEY"]
if (-not $tmdbKey) { $tmdbKey = [Environment]::GetEnvironmentVariable("TMDB_API_KEY") }
if ($tmdbKey -and -not $tmdbKey.ToLower().StartsWith("your-")) {
    try {
        $headers = @{ "Accept" = "application/json" }
        $tmdbUrl = "https://api.themoviedb.org/3/configuration"
        if ($tmdbKey.StartsWith("eyJ") -and $tmdbKey.Contains(".")) {
            $headers["Authorization"] = "Bearer $tmdbKey"
        } else {
            $tmdbUrl = "${tmdbUrl}?api_key=$tmdbKey"
        }
        $r = Invoke-WebRequest -Uri $tmdbUrl -Headers $headers -TimeoutSec 5 -UseBasicParsing
        $upstreamApis += [ordered]@{ name = "TMDB API"; status = if ($r.StatusCode -eq 200) { "OK" } else { "WARN" }; detail = "HTTP $($r.StatusCode)" }
    } catch {
        $upstreamApis += [ordered]@{ name = "TMDB API"; status = "FAIL"; detail = $_.Exception.Message }
    }
} else {
    $upstreamApis += [ordered]@{ name = "TMDB API"; status = "SKIP"; detail = "TMDB_API_KEY not configured" }
}

foreach ($probe in @(
    @{ Name = "AniList GraphQL"; Url = "https://graphql.anilist.co"; Method = "POST"; Body = '{"query":"{ __typename }"}' },
    @{ Name = "Bangumi API"; Url = "https://api.bgm.tv/calendar"; Method = "GET"; Body = $null },
    @{ Name = "iptv-org Index"; Url = "https://iptv-org.github.io/api/streams.json"; Method = "HEAD"; Body = $null }
)) {
    try {
        if ($probe.Method -eq "POST") {
            $r = Invoke-WebRequest -Uri $probe.Url -Method Post -ContentType "application/json" -Body $probe.Body -TimeoutSec 5 -UseBasicParsing
        } else {
            $r = Invoke-WebRequest -Uri $probe.Url -Method $probe.Method -TimeoutSec 5 -UseBasicParsing
        }
        $upstreamApis += [ordered]@{ name = $probe.Name; status = if ($r.StatusCode -ge 200 -and $r.StatusCode -lt 400) { "OK" } else { "WARN" }; detail = "HTTP $($r.StatusCode)" }
    } catch {
        $upstreamApis += [ordered]@{ name = $probe.Name; status = "FAIL"; detail = $_.Exception.Message }
    }
}

# 4. Code & Runtime Log Error Detector ("Which Code Broke")
$codeErrors = @()
$logFiles = Get-ChildItem -Path $LogDir -Filter "*.log" -File | Where-Object { $_.Name -notin @("session-history.log", "errors-history.log") }
$errPattern = "(error TS\d+|SyntaxError:|ReferenceError:|TypeError:|EADDRINUSE|Unhandled|Traceback|panicked at|FATAL|Cannot find module)"

foreach ($lf in $logFiles) {
    $tailLines = Get-Content $lf.FullName -Tail 80 -Encoding UTF8
    foreach ($line in $tailLines) {
        if ($line -match $errPattern) {
            $entry = [ordered]@{
                source = $lf.Name
                kind = "runtime-log"
                message = $line.Trim()
            }
            $codeErrors += $entry
        }
    }
}

$typecheckRan = $false
if ($Full) {
    $typecheckRan = $true
    Push-Location $RootDir
    try {
        $tscOut = & cmd.exe /c "pnpm -r typecheck 2>&1"
        $tscExit = $LASTEXITCODE
        if ($tscExit -ne 0) {
            foreach ($line in $tscOut) {
                $s = [string]$line
                if ($s -match "error TS\d+|ELIFECYCLE|Failed") {
                    $codeErrors += [ordered]@{
                        source = "pnpm -r typecheck"
                        kind = "typescript"
                        message = $s.Trim()
                    }
                    Write-ErrorEntry "TYPECHECK" $s.Trim()
                }
            }
        }
    } finally {
        Pop-Location
    }
}

foreach ($ce in $codeErrors) {
    if ($ce.kind -eq "runtime-log") {
        Write-ErrorEntry $ce.source $ce.message
    }
}

$report = [ordered]@{
    checkedAt = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")
    fullTypecheckRan = $typecheckRan
    apiKeys = $apiKeys
    localServices = $localServices
    upstreamApis = $upstreamApis
    codeErrors = ($codeErrors | Select-Object -First 25)
}

$report | ConvertTo-Json -Depth 5 | Set-Content -Path $DiagFile -Encoding UTF8
$okSvc = ($localServices | Where-Object { $_.status -eq "OK" }).Count
Write-SessionEntry "Diagnostics completed (Services OK: $okSvc/$($localServices.Count), Errors: $($codeErrors.Count), FullCheck: $typecheckRan)"
$report | ConvertTo-Json -Depth 5
