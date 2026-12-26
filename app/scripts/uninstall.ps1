$ErrorActionPreference = 'Continue'

$pluginsRoot = Join-Path $env:USERPROFILE ".gemini\config\plugins"
$agyDataDir = Join-Path $env:USERPROFILE ".gemini\antigravity"
$targets = @(
    (Join-Path $pluginsRoot "vestormer"),
    (Join-Path $pluginsRoot "gemini-token-live")
)
$states = @(
    (Join-Path $agyDataDir "vestormer-state.json"),
    (Join-Path $agyDataDir "gemini_widget_state.json")
)

Write-Host "=== GO CAI DAT ANTIGRAVITY TOKEN LIVE ===" -ForegroundColor Cyan

function Stop-VestormerProcesses {
    Get-CimInstance Win32_Process -ErrorAction SilentlyContinue | Where-Object {
        $_.ProcessId -ne $PID -and (
            ($_.Name -eq 'powershell.exe' -and $_.CommandLine -match '-File\s+"?[^"]*(vestormer|gemini-token-live|gemini-floating-widget)[\\/]widget[\\/]?widget\.ps1"?') -or
            ($_.Name -eq 'wscript.exe' -and $_.CommandLine -match '(vestormer|gemini-token-live)[\\/]widget[\\/]launch\.vbs') -or
            (($_.Name -in 'node.exe', 'Antigravity.exe', 'Antigravity IDE.exe') -and $_.CommandLine -match '(vestormer|gemini-token-live)[\\/]server[\\/]index\.mjs')
        )
    } | ForEach-Object {
        Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue
        Write-Host "[OK] Da dung $($_.Name) (PID $($_.ProcessId))" -ForegroundColor DarkGray
    }
}

Stop-VestormerProcesses
Start-Sleep -Milliseconds 400

foreach ($dir in $targets) {
    if (-not (Test-Path $dir)) { continue }
    for ($i = 1; $i -le 5; $i++) {
        try {
            Remove-Item -Path $dir -Recurse -Force -ErrorAction Stop
            Write-Host "[OK] Da xoa: $dir" -ForegroundColor Green
            break
        } catch {
            Stop-VestormerProcesses
            Start-Sleep -Milliseconds 350
        }
    }
}

foreach ($sf in $states) {
    if (Test-Path $sf) {
        Remove-Item -Path $sf -Force -ErrorAction SilentlyContinue
        Write-Host "[OK] Da xoa state: $sf" -ForegroundColor Green
    }
}

$pluginsFile = Join-Path $env:USERPROFILE ".gemini\antigravity\cli-control-plugins.json"
if (Test-Path $pluginsFile) {
    try {
        $existingPlugins = Get-Content $pluginsFile -Raw -Encoding UTF8 | ConvertFrom-Json
        $kept = @()
        if ($existingPlugins -is [System.Array]) {
            $kept = @($existingPlugins | Where-Object { $_.id -ne 'antigravity-token-live' })
        } elseif ($existingPlugins -and $existingPlugins.plugins) {
            $kept = @($existingPlugins.plugins | Where-Object { $_.id -ne 'antigravity-token-live' })
        }
        $tmp = "$pluginsFile.$PID.tmp"
        [System.IO.File]::WriteAllText($tmp, (@{ plugins = @($kept) } | ConvertTo-Json -Depth 5), (New-Object System.Text.UTF8Encoding($false)))
        Move-Item -Path $tmp -Destination $pluginsFile -Force
        Write-Host "[OK] Da go muc antigravity-token-live khoi cli-control-plugins.json" -ForegroundColor Green
    } catch {}
}

Write-Host "[XONG] Da go bo sach se Antigravity Token Live." -ForegroundColor Cyan
