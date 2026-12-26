# Vestormer - Always-on-Top Gemini Floating Widget
Add-Type -AssemblyName PresentationFramework, PresentationCore, WindowsBase

$createdNew = $false
$mutex = New-Object System.Threading.Mutex($true, "Global\VestormerGeminiLiveMutex", [ref]$createdNew)
if (-not $createdNew) { exit 0 }

$ErrorActionPreference = 'SilentlyContinue'
$agyRoot = Join-Path $env:USERPROFILE ".gemini"
$stateFile = Join-Path $agyRoot "antigravity\vestormer-state.json"

$EXP_W = 428.0; $COL_W = 100.0; $TRACK_W = 400.0; $EXP_H = 36.0; $COL_H = 17.0
$VALID_LANG = @('en', 'vi')
$I18N_STATUS = @{
    en = @{ wt = '📅 Weekly'; ft = '⏱️ 5-Hour'; na = 'No data yet'; dep = 'Depleted'; crit = 'Very Low'; warn = 'Low'; med = 'Medium'; high = 'High'; ref = 'Refreshing...'; tip = 'Collapse / Expand'; u = @(' days',' hours',' minutes',' seconds'); noProc = 'Antigravity process not found.'; connErr = 'Local LS disconnected:' }
    vi = @{ wt = '📅 Tuần'; ft = '⏱️ 5 Giờ'; na = 'Chưa nhận được dữ liệu'; dep = 'Cạn'; crit = 'Sắp cạn'; warn = 'Thấp'; med = 'Trung bình'; high = 'Cao'; ref = 'Đang làm mới...'; tip = 'Thu gọn / Mở rộng'; u = @(' ngày',' giờ',' phút',' giây'); noProc = 'Không tìm thấy tiến trình Antigravity đang chạy.'; connErr = 'Mất kết nối cục bộ:' }
}

$script:lastGoodState = $null
function Read-State {
    $s = @{ left = [double]::NaN; top = 14.0; enabled = $true; blocked = $false; collapsed = $false; pollIntervalSec = 5; bgOpacity = 100; lang = 'en'; refreshNonce = 0; historyFile = $null }
    if (Test-Path $stateFile) {
        for ($i = 0; $i -lt 3; $i++) {
            try {
                $raw = Get-Content $stateFile -Raw -Encoding UTF8 -ErrorAction Stop | ConvertFrom-Json -ErrorAction Stop
                if ($null -ne $raw.left) { $s.left = [double]$raw.left }
                if ($null -ne $raw.top) { $s.top = [double]$raw.top }
                if ($null -ne $raw.enabled) { $s.enabled = [bool]$raw.enabled }
                if ($null -ne $raw.blocked) { $s.blocked = [bool]$raw.blocked }
                if ($null -ne $raw.collapsed) { $s.collapsed = [bool]$raw.collapsed }
                if ($null -ne $raw.pollIntervalSec -and [int]$raw.pollIntervalSec -ge 1) { $s.pollIntervalSec = [int]$raw.pollIntervalSec }
                if ($raw.bgMode -eq 'transparent') { $s.bgOpacity = 0 }
                elseif ($null -ne $raw.bgOpacity) { $s.bgOpacity = [Math]::Max(0, [Math]::Min(100, [int]$raw.bgOpacity)) }
                if ($raw.lang -and $VALID_LANG -contains "$($raw.lang)") { $s.lang = "$($raw.lang)" }
                if ($null -ne $raw.refreshNonce) { $s.refreshNonce = [long]$raw.refreshNonce }
                if ($raw.historyFile) { $s.historyFile = "$($raw.historyFile)" }
                $script:lastGoodState = $s.Clone()
                return $s
            } catch {
                if ($i -lt 2) { Start-Sleep -Milliseconds 25 }
            }
        }
        if ($null -ne $script:lastGoodState) { return $script:lastGoodState.Clone() }
    }
    return $s
}

function Save-State($win, [bool]$collapsed, [object]$blockedOverride = $null) {
    $tmp = "$stateFile.$PID.tmp"
    try {
        $dir = Split-Path $stateFile -Parent
        if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir -Force | Out-Null }
        $cur = Read-State
        $blk = if ($null -ne $blockedOverride) { [bool]$blockedOverride } else { [bool]$cur.blocked }
        $obj = [PSCustomObject]@{
            left = [Math]::Round($win.Left, 0); top = [Math]::Round($win.Top, 0)
            enabled = [bool]$cur.enabled; blocked = $blk; collapsed = [bool]$collapsed
            pollIntervalSec = [int]$cur.pollIntervalSec; bgOpacity = [int]$cur.bgOpacity; lang = $cur.lang
            refreshNonce = [long]$cur.refreshNonce; historyFile = $cur.historyFile
        }
        [System.IO.File]::WriteAllText($tmp, ($obj | ConvertTo-Json -Compress), (New-Object System.Text.UTF8Encoding($false)))
        for ($i = 0; $i -lt 3; $i++) {
            try {
                Move-Item -LiteralPath $tmp -Destination $stateFile -Force -ErrorAction Stop
                break
            } catch {
                if ($i -lt 2) { Start-Sleep -Milliseconds 25 }
            }
        }
    } catch {}
    if (Test-Path $tmp) { Remove-Item -LiteralPath $tmp -Force -ErrorAction SilentlyContinue }
}

$xaml = @"
<Window xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation"
        xmlns:x="http://schemas.microsoft.com/winfx/2006/xaml"
        Title="Antigravity Token Live" Width="428" SizeToContent="Height"
        WindowStyle="None" AllowsTransparency="True" Background="Transparent"
        Topmost="True" ShowInTaskbar="False" ResizeMode="NoResize">
    <Window.Resources>
        <DropShadowEffect x:Key="TxtShadow" ShadowDepth="0" BlurRadius="4" Opacity="0.95" Color="#000000"/>
        <Style TargetType="TextBlock">
            <Setter Property="Effect" Value="{StaticResource TxtShadow}"/>
            <Setter Property="FontFamily" Value="Segoe UI"/>
            <Setter Property="Typography.NumeralAlignment" Value="Tabular"/>
        </Style>
    </Window.Resources>
    <Border x:Name="RootBorder" Background="#EE10141E" BorderBrush="#334155" BorderThickness="1" CornerRadius="11" Padding="8,7" Cursor="SizeAll">
        <StackPanel>
            <Border x:Name="ErrorBox" Visibility="Collapsed" Background="#B02A1215" CornerRadius="6" Padding="8,4" Margin="0,0,0,4">
                <TextBlock x:Name="ErrorText" Foreground="#FCA5A5" FontSize="10.5" TextWrapping="Wrap"/>
            </Border>

            <Border x:Name="WeeklyCard" Background="#171E2E" BorderBrush="#263147" BorderThickness="1" CornerRadius="8" Padding="6,5">
                <Grid ClipToBounds="True">
                    <StackPanel x:Name="WeeklyExpandedPanel" Height="36" VerticalAlignment="Top">
                        <Grid Margin="0,0,0,5">
                            <Grid.ColumnDefinitions>
                                <ColumnDefinition Width="148"/><ColumnDefinition Width="188"/><ColumnDefinition Width="*"/>
                            </Grid.ColumnDefinitions>
                            <StackPanel Grid.Column="0" Orientation="Horizontal" VerticalAlignment="Center">
                                <TextBlock x:Name="WeeklyTitleText" Text="📅 Weekly" Foreground="#F1F5F9" FontSize="11.5" FontWeight="SemiBold" VerticalAlignment="Center"/>
                                <Border x:Name="WeeklyBadge" Background="#01000000" CornerRadius="8" BorderThickness="1" BorderBrush="#22C55E" Padding="5,0" Margin="6,0,0,0" VerticalAlignment="Center" Effect="{StaticResource TxtShadow}">
                                    <TextBlock x:Name="WeeklyBadgeText" Text="Cao" Foreground="#22C55E" FontSize="9.5" FontWeight="SemiBold" Effect="{x:Null}"/>
                                </Border>
                            </StackPanel>
                            <TextBlock x:Name="WeeklyResetText" Grid.Column="1" Text="⏳ --" Foreground="#E2E8F0" FontSize="10.5" HorizontalAlignment="Left" VerticalAlignment="Center"/>
                            <TextBlock x:Name="WeeklyPctText" Grid.Column="2" Text="--.--%" Foreground="#22C55E" FontSize="13.5" FontWeight="Bold" HorizontalAlignment="Right" VerticalAlignment="Center"/>
                        </Grid>
                        <Border Background="#4D1E293B" Height="6" CornerRadius="3" ClipToBounds="True" Effect="{StaticResource TxtShadow}">
                            <Border x:Name="WeeklyBar" Background="#22C55E" HorizontalAlignment="Left" Width="0" Height="6" CornerRadius="3"/>
                        </Border>
                    </StackPanel>
                    <StackPanel x:Name="WeeklyCollapsedPanel" Height="0" Opacity="0" VerticalAlignment="Center" HorizontalAlignment="Center">
                        <TextBlock x:Name="WeeklyCompactPctText" Text="--.--%" Foreground="#22C55E" FontSize="11.5" FontWeight="Bold" HorizontalAlignment="Center"/>
                    </StackPanel>
                </Grid>
            </Border>

            <Button x:Name="ToggleCollapseBtn" HorizontalAlignment="Center" Width="56" Height="16" Margin="0,1" Cursor="Hand" ToolTip="Thu gọn / Mở rộng">
                <Button.Template>
                    <ControlTemplate TargetType="Button">
                        <Border Background="#01000000" Padding="4,2"><ContentPresenter HorizontalAlignment="Center" VerticalAlignment="Center"/></Border>
                    </ControlTemplate>
                </Button.Template>
                <Path x:Name="ToggleArrowPath" Data="M 1,6 L 6.5,1 L 12,6" Stroke="#F1F5F9" StrokeThickness="1.8"
                      StrokeStartLineCap="Round" StrokeEndLineCap="Round" StrokeLineJoin="Round"
                      Width="13" Height="7" Opacity="0.52" Effect="{StaticResource TxtShadow}" RenderTransformOrigin="0.5,0.5">
                    <Path.RenderTransform><RotateTransform x:Name="ToggleArrowRotate" Angle="0"/></Path.RenderTransform>
                </Path>
            </Button>

            <Border x:Name="FiveHCard" Background="#171E2E" BorderBrush="#263147" BorderThickness="1" CornerRadius="8" Padding="6,5">
                <Grid ClipToBounds="True">
                    <StackPanel x:Name="FiveHExpandedPanel" Height="36" VerticalAlignment="Top">
                        <Grid Margin="0,0,0,5">
                            <Grid.ColumnDefinitions>
                                <ColumnDefinition Width="148"/><ColumnDefinition Width="188"/><ColumnDefinition Width="*"/>
                            </Grid.ColumnDefinitions>
                            <StackPanel Grid.Column="0" Orientation="Horizontal" VerticalAlignment="Center">
                                <TextBlock x:Name="FiveHTitleText" Text="⏱️ 5-Hour" Foreground="#F1F5F9" FontSize="11.5" FontWeight="SemiBold" VerticalAlignment="Center"/>
                                <Border x:Name="FiveHBadge" Background="#01000000" CornerRadius="8" BorderThickness="1" BorderBrush="#22C55E" Padding="5,0" Margin="6,0,0,0" VerticalAlignment="Center" Effect="{StaticResource TxtShadow}">
                                    <TextBlock x:Name="FiveHBadgeText" Text="Cao" Foreground="#22C55E" FontSize="9.5" FontWeight="SemiBold" Effect="{x:Null}"/>
                                </Border>
                            </StackPanel>
                            <TextBlock x:Name="FiveHResetText" Grid.Column="1" Text="⏳ --" Foreground="#E2E8F0" FontSize="10.5" HorizontalAlignment="Left" VerticalAlignment="Center"/>
                            <TextBlock x:Name="FiveHPctText" Grid.Column="2" Text="--.--%" Foreground="#22C55E" FontSize="13.5" FontWeight="Bold" HorizontalAlignment="Right" VerticalAlignment="Center"/>
                        </Grid>
                        <Border Background="#4D1E293B" Height="6" CornerRadius="3" ClipToBounds="True" Effect="{StaticResource TxtShadow}">
                            <Border x:Name="FiveHBar" Background="#22C55E" HorizontalAlignment="Left" Width="0" Height="6" CornerRadius="3"/>
                        </Border>
                    </StackPanel>
                    <StackPanel x:Name="FiveHCollapsedPanel" Height="0" Opacity="0" VerticalAlignment="Center" HorizontalAlignment="Center">
                        <TextBlock x:Name="FiveHCompactPctText" Text="--.--%" Foreground="#22C55E" FontSize="11.5" FontWeight="Bold" HorizontalAlignment="Center"/>
                    </StackPanel>
                </Grid>
            </Border>
        </StackPanel>
    </Border>
</Window>
"@

[xml]$xmlDoc = $xaml
$window = [Windows.Markup.XamlReader]::Load((New-Object System.Xml.XmlNodeReader $xmlDoc))
$ui = @{}
@('RootBorder','ErrorBox','ErrorText','WeeklyCard','FiveHCard','WeeklyExpandedPanel','WeeklyCollapsedPanel','WeeklyCompactPctText',
  'WeeklyTitleText','WeeklyBadge','WeeklyBadgeText','WeeklyPctText','WeeklyBar','WeeklyResetText','ToggleCollapseBtn','ToggleArrowPath','ToggleArrowRotate',
  'FiveHTitleText','FiveHExpandedPanel','FiveHCollapsedPanel','FiveHCompactPctText','FiveHBadge','FiveHBadgeText','FiveHPctText','FiveHBar','FiveHResetText'
) | ForEach-Object { $ui[$_] = $window.FindName($_) }

$state = Read-State
if (-not $state.enabled -or $state.blocked) { try { $mutex.ReleaseMutex(); $mutex.Dispose() } catch {}; exit 0 }

$script:isCollapsed = [bool]$state.collapsed
$script:currentPollSec = [int]$state.pollIntervalSec
$script:currentBgOpacity = [int]$state.bgOpacity
$script:currentLang = $state.lang
$script:lastRefreshNonce = [long]$state.refreshNonce
$script:renderCache = @{}
function Apply-WidgetLang([string]$langCode) {
    $L = $I18N_STATUS[$langCode]
    $ui['ToggleCollapseBtn'].ToolTip = $L.tip
    $ui['WeeklyTitleText'].Text = $L.wt
    $ui['FiveHTitleText'].Text = $L.ft
}
Apply-WidgetLang $script:currentLang

$bc = New-Object System.Windows.Media.BrushConverter
$inv = [System.Globalization.CultureInfo]::InvariantCulture

function Apply-Bg([int]$op, [bool]$collapsed) {
    if ($op -le 0) {
        $t = @{ rb = '#01000000'; rbd = '#00000000'; rbt = 0; cb = '#00000000'; cbd = '#00000000'; cbt = 0; cpad = '0' }
    } elseif ($op -ge 100) {
        $t = @{ rb = '#EE10141E'; rbd = '#334155'; rbt = 1; cb = '#171E2E'; cbd = '#263147'; cbt = 1; cpad = '6,5' }
    } else {
        $fa = '{0:X2}' -f [int][Math]::Round($op * 2.38)
        $fca = '{0:X2}' -f [int][Math]::Round($op * 1.4)
        $fba = '{0:X2}' -f [int][Math]::Min(180, [Math]::Round($op * 1.6 + 24))
        $t = @{ rb = "#${fa}0F172A"; rbd = "#${fba}94A3B8"; rbt = 1; cb = "#${fca}1E293B"; cbd = '#00000000'; cbt = 0; cpad = '6,4' }
    }
    $ui['RootBorder'].Background = $bc.ConvertFromString($t.rb)
    $ui['RootBorder'].BorderBrush = $bc.ConvertFromString($t.rbd)
    $ui['RootBorder'].BorderThickness = [System.Windows.Thickness]::new($t.rbt)
    foreach ($card in @($ui['WeeklyCard'], $ui['FiveHCard'])) {
        $card.Background = $bc.ConvertFromString($(if ($collapsed) { '#00000000' } else { $t.cb }))
        $card.BorderBrush = $bc.ConvertFromString($(if ($collapsed) { '#00000000' } else { $t.cbd }))
        $card.BorderThickness = [System.Windows.Thickness]::new($(if ($collapsed) { 0 } else { $t.cbt }))
        $card.Padding = if ($collapsed) { [System.Windows.Thickness]::new(0) } else { [System.Windows.ThicknessConverter]::new().ConvertFromString($t.cpad) }
    }
}

function Anim($target, $prop, [double]$to, [int]$ms = 220) {
    $ease = New-Object System.Windows.Media.Animation.CubicEase; $ease.EasingMode = [System.Windows.Media.Animation.EasingMode]::EaseInOut
    $a = New-Object System.Windows.Media.Animation.DoubleAnimation
    $a.To = $to; $a.Duration = [System.Windows.Duration]::new([TimeSpan]::FromMilliseconds($ms)); $a.EasingFunction = $ease
    $target.BeginAnimation($prop, $a)
}

function Set-Collapse([bool]$collapse, [bool]$animate) {
    $script:isCollapsed = $collapse
    $vLeft = [System.Windows.SystemParameters]::VirtualScreenLeft
    $vRight = $vLeft + [System.Windows.SystemParameters]::VirtualScreenWidth
    $curW = if ($window.ActualWidth -gt 0) { $window.ActualWidth } else { $window.Width }
    $targetW = if ($collapse) { $COL_W } else { $EXP_W }
    $targetLeft = [Math]::Max($vLeft, [Math]::Min($vRight - $targetW, $window.Left + ($curW - $targetW) / 2.0))
    $angle = if ($collapse) { 180.0 } else { 0.0 }
    $pairs = @(
        @($ui['WeeklyExpandedPanel'], $(if ($collapse) { 0.0 } else { $EXP_H }), $(if ($collapse) { 0.0 } else { 1.0 })),
        @($ui['FiveHExpandedPanel'],  $(if ($collapse) { 0.0 } else { $EXP_H }), $(if ($collapse) { 0.0 } else { 1.0 })),
        @($ui['WeeklyCollapsedPanel'], $(if ($collapse) { $COL_H } else { 0.0 }), $(if ($collapse) { 1.0 } else { 0.0 })),
        @($ui['FiveHCollapsedPanel'],  $(if ($collapse) { $COL_H } else { 0.0 }), $(if ($collapse) { 1.0 } else { 0.0 }))
    )

    if ($animate) {
        Anim $window ([System.Windows.Window]::WidthProperty) $targetW 220
        Anim $window ([System.Windows.Window]::LeftProperty) $targetLeft 220
        Anim $ui['ToggleArrowRotate'] ([System.Windows.Media.RotateTransform]::AngleProperty) $angle 220
        foreach ($p in $pairs) {
            Anim $p[0] ([System.Windows.FrameworkElement]::HeightProperty) $p[1] 220
            Anim $p[0] ([System.Windows.UIElement]::OpacityProperty) $p[2] 180
        }
        $window.Left = $targetLeft
        Save-State $window $collapse
    } else {
        $window.Width = $targetW; $ui['ToggleArrowRotate'].Angle = $angle
        foreach ($p in $pairs) { $p[0].Height = $p[1]; $p[0].Opacity = $p[2] }
    }
    Apply-Bg $script:currentBgOpacity $collapse
}

Set-Collapse $script:isCollapsed $false
$wa = [System.Windows.SystemParameters]::WorkArea
$vLeft = [System.Windows.SystemParameters]::VirtualScreenLeft
$vTop = [System.Windows.SystemParameters]::VirtualScreenTop
$vRight = $vLeft + [System.Windows.SystemParameters]::VirtualScreenWidth
$vBottom = $vTop + [System.Windows.SystemParameters]::VirtualScreenHeight
$initW = if ($script:isCollapsed) { $COL_W } else { $EXP_W }
$window.Left = if ([double]::IsNaN($state.left) -or $state.left -lt $vLeft -or $state.left -gt ($vRight - 40)) { $wa.Right - $initW - 16 } else { $state.left }
$window.Top = if ($state.top -lt $vTop -or $state.top -gt ($vBottom - 40)) { $wa.Top + 14 } else { $state.top }

$ui['ToggleCollapseBtn'].Add_PreviewMouseLeftButtonDown({ $_.Handled = $true; Set-Collapse (-not $script:isCollapsed) $true })
$ui['ToggleCollapseBtn'].Add_MouseEnter({ Anim $ui['ToggleArrowPath'] ([System.Windows.UIElement]::OpacityProperty) 1.0 120 })
$ui['ToggleCollapseBtn'].Add_MouseLeave({ Anim $ui['ToggleArrowPath'] ([System.Windows.UIElement]::OpacityProperty) 0.52 180 })
$ui['RootBorder'].Add_MouseLeftButtonDown({
    if ($_.ChangedButton -eq 'Left') {
        try {
            $curLeft = $window.Left; $window.BeginAnimation([System.Windows.Window]::LeftProperty, $null); $window.Left = $curLeft
            $window.DragMove(); Save-State $window $script:isCollapsed
        } catch {}
    }
})

$syncHash = [hashtable]::Synchronized(@{ LatestPayload = $null; LastError = $null; Fetching = $false; FreeCount = 0 })
$fetchScript = {
    param($sync, $agyRootPath)
    $sync.Fetching = $true
    try {
        [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
        $toRow = {
            param($w)
            if ($w -and $w.available) {
                [PSCustomObject]@{ Available = $true; Pct = [double]$w.remainingPercentage; ResetIso = "$($w.resetTimeIso)" }
            }
        }
        $bridgePoll = $null
        try { $bridgePoll = Invoke-RestMethod -Uri "http://127.0.0.1:4415/api/poll" -TimeoutSec 6 -ErrorAction Stop } catch {}
        if ($null -ne $bridgePoll) {
            if (-not $bridgePoll.connected) {
                if ($bridgePoll.errorCode -eq "NO_PROCESS") { throw "ERR_NO_PROC" }
                throw "ERR_CONN|$($bridgePoll.error)"
            }
            $weekly = & $toRow $bridgePoll.windows.weekly
            $fiveHour = & $toRow $bridgePoll.windows.fiveHour
            if ($weekly -and $fiveHour) { $sync.FreeCount = 0 } else { $sync.FreeCount++ }
            $sync.LatestPayload = [PSCustomObject]@{ Weekly = $weekly; FiveHour = $fiveHour }
            $sync.LastError = $null
            return
        }

        $alive = @{}; Get-Process -ErrorAction SilentlyContinue | ForEach-Object { $alive[$_.Id] = $true }
        $hubs = @(
            (Get-ChildItem -Path (Join-Path $agyRootPath "antigravity\daemon") -Filter "hub_*.json" -ErrorAction SilentlyContinue),
            (Get-ChildItem -Path (Join-Path $agyRootPath "antigravity-cli\daemon") -Filter "cli_*.json" -ErrorAction SilentlyContinue)
        ) | ForEach-Object { $_ } | Where-Object { $_ } | Sort-Object LastWriteTime -Descending | Select-Object -First 12
        $candidates = @()
        foreach ($h in $hubs) {
            try {
                $info = Get-Content $h.FullName -Raw -Encoding UTF8 | ConvertFrom-Json
                if ($info.httpPort -and $info.csrfToken -and $info.pid -and $alive.ContainsKey([int]$info.pid)) { $candidates += $info }
            } catch {}
        }
        if ($candidates.Count -eq 0) { throw "ERR_NO_PROC" }

        $summary = $null; $lastErr = $null
        foreach ($ep in $candidates) {
            try {
                $hdr = @{ "Content-Type" = "application/json"; "x-codeium-csrf-token" = "$($ep.csrfToken)" }
                $summary = Invoke-RestMethod -Uri "http://127.0.0.1:$($ep.httpPort)/exa.language_server_pb.LanguageServerService/RetrieveUserQuotaSummary" -Method Post -Headers $hdr -Body '{"forceRefresh":true}' -TimeoutSec 5
                break
            } catch { $lastErr = $_.Exception.Message }
        }
        if (-not $summary) { throw "ERR_CONN|$lastErr" }

        $weekly = $null; $fiveHour = $null
        foreach ($g in ($summary.response.groups | Where-Object { $_ })) {
            $gn = "$($g.displayName) $($g.name)".ToLower()
            if ($gn -match "claude|gpt|openai|anthropic|\b3p\b" -or $gn -notmatch "gemini|google") { continue }
            foreach ($b in $g.buckets) {
                $bid = "$($b.bucketId)".ToLower(); $win = "$($b.window)".ToLower()
                if ($bid -match "argon" -or $null -eq $b.remainingFraction) { continue }
                [double]$pct = [Math]::Round([Math]::Max(0.0, [Math]::Min(100.0, [double]$b.remainingFraction * 100.0)), 2)
                if (($bid -match "weekly" -or $win -eq "weekly") -and -not $weekly) { $weekly = [PSCustomObject]@{ Available = $true; Pct = $pct; ResetIso = "$($b.resetTime)" } }
                elseif (($bid -match "5h" -or $win -eq "5h") -and -not $fiveHour) { $fiveHour = [PSCustomObject]@{ Available = $true; Pct = $pct; ResetIso = "$($b.resetTime)" } }
            }
        }
        if ($weekly -and $fiveHour) { $sync.FreeCount = 0 } else { $sync.FreeCount++ }
        $sync.LatestPayload = [PSCustomObject]@{ Weekly = $weekly; FiveHour = $fiveHour }
        $sync.LastError = $null
    } catch { $sync.LastError = $_.Exception.Message } finally { $sync.Fetching = $false }
}

$runspacePool = [runspacefactory]::CreateRunspacePool(1, 1); $runspacePool.Open()
$script:activePs = $null; $script:activeHandle = $null

function Start-Fetch {
    if ($null -ne $script:activePs -and $script:activeHandle.IsCompleted) {
        try { $null = $script:activePs.EndInvoke($script:activeHandle); $script:activePs.Dispose() } catch {}
        $script:activePs = $null; $script:activeHandle = $null
    }
    if ($syncHash.Fetching -or $null -ne $script:activePs) { return }
    $ps = [powershell]::Create(); $ps.RunspacePool = $runspacePool
    [void]$ps.AddScript($fetchScript).AddArgument($syncHash).AddArgument($agyRoot)
    $script:activePs = $ps; $script:activeHandle = $ps.BeginInvoke()
}

function Format-Countdown($iso) {
    $L = $I18N_STATUS[$script:currentLang]
    if ([string]::IsNullOrWhiteSpace($iso)) { return "--" }
    try {
        $d = ([DateTimeOffset]::Parse($iso)).UtcDateTime - [DateTime]::UtcNow
        if ($d.TotalSeconds -le 0) { return $L.ref }
        $u = $L.u
        if ($d.Days -gt 0) { return "{0:D2}{1} {2:D2}{3} {4:D2}{5}" -f $d.Days, $u[0], $d.Hours, $u[1], $d.Minutes, $u[2] }
        if ($d.Hours -gt 0) { return "{0:D2}{1} {2:D2}{3} {4:D2}{5}" -f $d.Hours, $u[1], $d.Minutes, $u[2], $d.Seconds, $u[3] }
        return "{0:D2}{1} {2:D2}{3}" -f $d.Minutes, $u[2], $d.Seconds, $u[3]
    } catch { return "--" }
}

function Render-Row($win, $prefix) {
    $L = $I18N_STATUS[$script:currentLang]
    if (-not $win -or -not $win.Available) {
        $naKey = "na|$($script:currentLang)"
        if ($script:renderCache[$prefix] -ne $naKey) {
            $script:renderCache[$prefix] = $naKey
            $gb = $bc.ConvertFromString("#94A3B8")
            $ui["$($prefix)PctText"].Text = "--.--%"; $ui["$($prefix)PctText"].Foreground = $gb
            $ui["$($prefix)CompactPctText"].Text = "--.--%"; $ui["$($prefix)CompactPctText"].Foreground = $gb
            $ui["$($prefix)BadgeText"].Text = $L.na; $ui["$($prefix)BadgeText"].Foreground = $gb; $ui["$($prefix)Badge"].BorderBrush = $gb
            Anim $ui["$($prefix)Bar"] ([System.Windows.FrameworkElement]::WidthProperty) 0.0 180
            $ui["$($prefix)ResetText"].Text = "⏳ --"
        }
        return
    }
    [double]$pct = [double]$win.Pct
    $pctStr = $pct.ToString("0.00", $inv) + "%"
    $hex = if ($pct -le 10.0) { "#EF4444" } elseif ($pct -le 30.0) { "#F59E0B" } elseif ($pct -le 60.0) { "#38BDF8" } else { "#22C55E" }
    $lbl = if ($pct -le 0.0) { $L.dep } elseif ($pct -le 10.0) { $L.crit } elseif ($pct -le 30.0) { $L.warn } elseif ($pct -le 60.0) { $L.med } else { $L.high }
    $key = "$pctStr|$hex|$lbl"
    if ($script:renderCache[$prefix] -ne $key) {
        $script:renderCache[$prefix] = $key
        $br = $bc.ConvertFromString($hex)
        $ui["$($prefix)PctText"].Text = $pctStr; $ui["$($prefix)PctText"].Foreground = $br
        $ui["$($prefix)CompactPctText"].Text = $pctStr; $ui["$($prefix)CompactPctText"].Foreground = $br
        $ui["$($prefix)BadgeText"].Text = $lbl; $ui["$($prefix)BadgeText"].Foreground = $br; $ui["$($prefix)Badge"].BorderBrush = $br
        $ui["$($prefix)Bar"].Background = $br
        Anim $ui["$($prefix)Bar"] ([System.Windows.FrameworkElement]::WidthProperty) ([Math]::Max(0.0, ($pct / 100.0) * $TRACK_W)) 180
    }
    $cd = "⏳ " + (Format-Countdown $win.ResetIso)
    if ($ui["$($prefix)ResetText"].Text -ne $cd) { $ui["$($prefix)ResetText"].Text = $cd }
}

$pollTimer = New-Object System.Windows.Threading.DispatcherTimer
$pollTimer.Interval = [TimeSpan]::FromSeconds($script:currentPollSec)
$pollTimer.Add_Tick({ Start-Fetch })

function Test-HostRunning {
    if (Get-Process -Name "Antigravity","Antigravity IDE","agy" -ErrorAction SilentlyContinue) { return $true }
    try {
        foreach ($ep in [System.Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners()) {
            if ($ep.Port -eq 4411 -or $ep.Port -eq 4412) { return $true }
        }
    } catch {}
    return $false
}

$script:missingCount = 0
$uiTimer = New-Object System.Windows.Threading.DispatcherTimer
$uiTimer.Interval = [TimeSpan]::FromSeconds(1)
$uiTimer.Add_Tick({
    if (-not (Test-HostRunning)) {
        if (++$script:missingCount -ge 2) { Save-State $window $script:isCollapsed; $window.Close(); return }
    } else { $script:missingCount = 0 }

    $sh = Read-State
    if (-not $sh.enabled -or $sh.blocked) { $window.Close(); return }
    if ($sh.lang -ne $script:currentLang) { $script:currentLang = $sh.lang; Apply-WidgetLang $script:currentLang }
    if ($sh.bgOpacity -ne $script:currentBgOpacity) { $script:currentBgOpacity = $sh.bgOpacity; Apply-Bg $script:currentBgOpacity $script:isCollapsed }
    if ($sh.pollIntervalSec -ne $script:currentPollSec) { $script:currentPollSec = $sh.pollIntervalSec; $pollTimer.Interval = [TimeSpan]::FromSeconds($script:currentPollSec); Start-Fetch }
    if ($sh.refreshNonce -ne $script:lastRefreshNonce) { $script:lastRefreshNonce = $sh.refreshNonce; Start-Fetch }

    if ($syncHash.LastError) {
        $L = $I18N_STATUS[$script:currentLang]
        $errMsg = if ($syncHash.LastError -eq "ERR_NO_PROC") { $L.noProc } elseif ($syncHash.LastError -like "ERR_CONN|*") { "$($L.connErr) $($syncHash.LastError.Substring(9))" } else { $syncHash.LastError }
        $ui['ErrorBox'].Visibility = 'Visible'; $ui['ErrorText'].Text = $errMsg
    } elseif ($ui['ErrorBox'].Visibility -ne 'Collapsed') { $ui['ErrorBox'].Visibility = 'Collapsed' }

    if ($syncHash.LatestPayload) {
        if (-not $syncHash.LastError -and $syncHash.FreeCount -ge 3) {
            Save-State $window $script:isCollapsed $true
            $window.Close(); return
        }
        Render-Row $syncHash.LatestPayload.Weekly "Weekly"
        Render-Row $syncHash.LatestPayload.FiveHour "FiveH"
    }
})

$window.Add_Loaded({ Apply-Bg $script:currentBgOpacity $script:isCollapsed; Start-Fetch; $uiTimer.Start(); $pollTimer.Start() })
$window.Add_Closed({
    $uiTimer.Stop(); $pollTimer.Stop()
    try { $runspacePool.Close(); $runspacePool.Dispose() } catch {}
    try { $mutex.ReleaseMutex(); $mutex.Dispose() } catch {}
})
[void]$window.ShowDialog()
