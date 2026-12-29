$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$vestormerRoot = Split-Path -Parent $root
$sourcePlugin = Join-Path $root "plugin"
$historyFile = Join-Path $vestormerRoot "History.json"
$pluginsRoot = Join-Path $env:USERPROFILE ".gemini\config\plugins"
$targetDir = Join-Path $pluginsRoot "vestormer"
$legacyDir = Join-Path $pluginsRoot "gemini-token-live"
$agyDataDir = Join-Path $env:USERPROFILE ".gemini\antigravity"
$stateFile = Join-Path $agyDataDir "vestormer-state.json"
$pluginsFile = Join-Path $agyDataDir "cli-control-plugins.json"

Write-Host "=== CAI DAT ANTIGRAVITY TOKEN LIVE ===" -ForegroundColor Cyan
if (-not (Test-Path $sourcePlugin)) {
    Write-Host "[LOI] Khong tim thay thu muc plugin." -ForegroundColor Red
    exit 1
}

# 1. Dung widget & MCP server cu (ca vestormer lan ban cu gemini-token-live)
Get-CimInstance Win32_Process -ErrorAction SilentlyContinue | Where-Object {
    $_.ProcessId -ne $PID -and (
        ($_.Name -eq 'powershell.exe' -and $_.CommandLine -match '-File\s+"?[^"]*(vestormer|gemini-token-live|gemini-floating-widget)[\\/]widget[\\/]?widget\.ps1"?') -or
        ($_.Name -eq 'wscript.exe' -and $_.CommandLine -match '(vestormer|gemini-token-live)[\\/]widget[\\/]launch\.vbs') -or
        (($_.Name -eq 'node.exe' -or $_.Name -eq 'Antigravity.exe' -or $_.Name -eq 'Antigravity IDE.exe') -and $_.CommandLine -match '(vestormer|gemini-token-live)[\\/]server[\\/]index\.mjs')
    )
} | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
Start-Sleep -Milliseconds 400
Remove-Item -LiteralPath (Join-Path $agyDataDir "vestormer-widget.pid") -Force -ErrorAction SilentlyContinue

if (Test-Path $legacyDir) { Remove-Item -Path $legacyDir -Recurse -Force -ErrorAction SilentlyContinue }

# 2. Copy plugin vao ~/.gemini/config/plugins/vestormer
New-Item -ItemType Directory -Path $targetDir -Force | Out-Null
Copy-Item -Path (Join-Path $sourcePlugin "*") -Destination $targetDir -Recurse -Force
Write-Host "[OK] Da cai plugin vao: $targetDir" -ForegroundColor Green

# 3. Neu may chua co Node.js, tu dung Antigravity.exe (ELECTRON_RUN_AS_NODE=1)
$daemonExe = $null
$daemonUseElectron = $false
$nodeCmd = Get-Command node -ErrorAction SilentlyContinue
if ($nodeCmd) {
    $daemonExe = $nodeCmd.Source
} else {
    $agyExe = @(
        (Join-Path $env:LOCALAPPDATA "Programs\Antigravity\Antigravity.exe"),
        (Join-Path $env:ProgramFiles "Antigravity\Antigravity.exe"),
        (Join-Path $env:LOCALAPPDATA "Programs\Antigravity IDE\Antigravity IDE.exe"),
        (Join-Path $env:ProgramFiles "Antigravity IDE\Antigravity IDE.exe")
    ) | Where-Object { Test-Path $_ } | Select-Object -First 1
    if ($agyExe) {
        $daemonExe = $agyExe
        $daemonUseElectron = $true
        $cfg = @{ mcpServers = @{ monitor = @{ command = $agyExe; args = @('${PLUGIN_ROOT}/server/index.mjs'); env = @{ ELECTRON_RUN_AS_NODE = '1' } } } }
        [System.IO.File]::WriteAllText((Join-Path $targetDir "mcp_config.json"), ($cfg | ConvertTo-Json -Depth 5), (New-Object System.Text.UTF8Encoding($false)))
        Write-Host "[OK] Tu dong cau hinh chay bang $(Split-Path $agyExe -Leaf)" -ForegroundColor Yellow
    } else {
        Write-Host "[CANH BAO] Chua tim thay Node.js, Antigravity.exe hoac Antigravity IDE.exe." -ForegroundColor Yellow
    }
}

# 4. Khoi tao History.json (ngoai thu muc goc) & cap nhat historyFile trong state
if (-not (Test-Path $historyFile)) {
    [System.IO.File]::WriteAllText($historyFile, '{}', (New-Object System.Text.UTF8Encoding($false)))
    Write-Host "[OK] Da tao file lich su: $historyFile" -ForegroundColor Green
}

New-Item -ItemType Directory -Path $agyDataDir -Force | Out-Null
$stateObj = @{ left = $null; top = 14; enabled = $true; blocked = $false; collapsed = $false; pollIntervalSec = 5; bgOpacity = 100; lang = "en"; refreshNonce = 0; historyFile = $historyFile }
if (Test-Path $stateFile) {
    try {
        $existing = Get-Content $stateFile -Raw -Encoding UTF8 | ConvertFrom-Json
        foreach ($prop in $existing.PSObject.Properties) { $stateObj[$prop.Name] = $prop.Value }
        $stateObj["historyFile"] = $historyFile
    } catch {}
}
[System.IO.File]::WriteAllText($stateFile, ($stateObj | ConvertTo-Json -Compress), (New-Object System.Text.UTF8Encoding($false)))

$kept = @()
if (Test-Path $pluginsFile) {
    try {
        $existingPlugins = Get-Content $pluginsFile -Raw -Encoding UTF8 | ConvertFrom-Json
        if ($existingPlugins -is [System.Array]) {
            $kept = @($existingPlugins | Where-Object { $_.id -ne 'antigravity-token-live' })
        } elseif ($existingPlugins -and $existingPlugins.plugins) {
            $kept = @($existingPlugins.plugins | Where-Object { $_.id -ne 'antigravity-token-live' })
        }
    } catch {}
}
$base = ('http' + '://') + (('127','0','0','1') -join '.') + ':4415'
$entry = [ordered]@{ id = 'antigravity-token-live'; name = 'Antigravity Token Live'; url = "$base/"; icon = "$base/assets/logo.png"; badge = 'TL'; enabled = $true; order = 10 }
$tmp = "$pluginsFile.$PID.tmp"
[System.IO.File]::WriteAllText($tmp, (@{ plugins = @($kept + $entry) } | ConvertTo-Json -Depth 5), (New-Object System.Text.UTF8Encoding($false)))
Move-Item -Path $tmp -Destination $pluginsFile -Force
Write-Host "[OK] Da dang ky Khe Plugin CLI Control: $pluginsFile" -ForegroundColor Green

# 5. Khoi chay HTTP daemon nen doc lap & neu Antigravity dang chay, bat Popup ngay
$daemonEntry = Join-Path $targetDir "server\index.mjs"
if ($daemonExe -and (Test-Path $daemonEntry)) {
    $prevElectron = $env:ELECTRON_RUN_AS_NODE
    try {
        if ($daemonUseElectron) { $env:ELECTRON_RUN_AS_NODE = '1' }
        Start-Process -FilePath $daemonExe -ArgumentList @("`"$daemonEntry`"", "--http-daemon") -WindowStyle Hidden
        $daemonPort = $null
        for ($i = 0; $i -lt 5 -and -not $daemonPort; $i++) {
            Start-Sleep -Milliseconds 400
            foreach ($p in 4415..4417) {
                try {
                    $r = Invoke-RestMethod -Uri (('http' + '://') + (('127','0','0','1') -join '.') + ":$p/api/health") -TimeoutSec 1 -ErrorAction Stop
                    if ($r.ok -eq $true -and $r.plugin -eq 'antigravity-token-live') { $daemonPort = $p; break }
                } catch {}
            }
        }
        if ($daemonPort) {
            Write-Host "[OK] Da khoi chay HTTP daemon nen (cong $daemonPort)." -ForegroundColor Green
        } else {
            Write-Host "[CANH BAO] Chua xac nhan duoc HTTP daemon tren cong 4415-4417." -ForegroundColor Yellow
        }
    } finally {
        if ($daemonUseElectron) {
            if ($null -ne $prevElectron) { $env:ELECTRON_RUN_AS_NODE = $prevElectron }
            else { Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue }
        }
    }
}

$hostRunning = [bool](Get-Process -Name "Antigravity","Antigravity IDE","agy" -ErrorAction SilentlyContinue)
if (-not $hostRunning) {
    try {
        foreach ($ep in [System.Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners()) {
            if ($ep.Port -eq 4411 -or $ep.Port -eq 4412) { $hostRunning = $true; break }
        }
    } catch {}
}

if ($hostRunning -and (-not $stateObj["blocked"])) {
    $vbs = Join-Path $targetDir "widget\launch.vbs"
    if (Test-Path $vbs) {
        Start-Process -FilePath "wscript.exe" -ArgumentList "`"$vbs`"" -WindowStyle Hidden
        Write-Host "[OK] Antigravity dang mo -> da khoi chay Popup noi Antigravity Token Live!" -ForegroundColor Green
    }
    Write-Host "[LUU Y] Neu chua thay tab Antigravity Token Live o thanh ben, hay khoi dong lai Antigravity 1 lan." -ForegroundColor Cyan
} else {
    Write-Host "[XONG] Hay mo Antigravity len: Antigravity Token Live se tu dong chay cung luc!" -ForegroundColor Cyan
}
