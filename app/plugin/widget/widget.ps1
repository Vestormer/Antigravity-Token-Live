# Vestormer - Always-on-Top Gemini Floating Widget
Add-Type -AssemblyName PresentationFramework, PresentationCore, WindowsBase, System.Windows.Forms

$createdNew = $false
$mutex = New-Object System.Threading.Mutex($true, "Global\VestormerGeminiLiveMutex", [ref]$createdNew)
if (-not $createdNew) { exit 0 }

$ErrorActionPreference = 'SilentlyContinue'
$agyRoot = Join-Path $env:USERPROFILE ".gemini"
$stateFile = Join-Path $agyRoot "antigravity\vestormer-state.json"
$pidFile = Join-Path $agyRoot "antigravity\vestormer-widget.pid"

$EXP_W = 428.0; $COL_W = 336.0; $TRACK_W = 400.0; $EXP_H = 36.0; $COL_H = 18.0; $BTN_EXP_H = 16.0; $BTN_REST_H = 2.0
$VALID_LANG = @('en', 'vi')
$I18N_STATUS = @{
    en = @{ wt = '📅 Weekly'; ft = '⏱️ 5-Hour'; cw = 'Week:'; cf = '5-Hour:'; na = 'No data yet'; dep = 'Depleted'; crit = 'Very Low'; warn = 'Low'; med = 'Medium'; high = 'High'; ref = 'Refreshing...'; tip = 'Collapse / Expand'; u = @(' days',' hours',' minutes',' seconds'); noProc = 'Antigravity process not found.'; connErr = 'Local LS disconnected:' }
    vi = @{ wt = '📅 Tuần'; ft = '⏱️ 5 Giờ'; cw = 'Tuần:'; cf = '5 Giờ:'; na = 'Chưa nhận được dữ liệu'; dep = 'Cạn'; crit = 'Sắp cạn'; warn = 'Thấp'; med = 'Trung bình'; high = 'Cao'; ref = 'Đang làm mới...'; tip = 'Thu gọn / Mở rộng'; u = @(' ngày',' giờ',' phút',' giây'); noProc = 'Không tìm thấy tiến trình Antigravity đang chạy.'; connErr = 'Mất kết nối cục bộ:' }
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

function Save-State($win, [bool]$collapsed, [object]$blockedOverride = $null, [object]$leftOverride = $null, [object]$topOverride = $null) {
    $tmp = "$stateFile.$PID.tmp"
    try {
        $dir = Split-Path $stateFile -Parent
        if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir -Force | Out-Null }
        $cur = Read-State
        $blk = if ($null -ne $blockedOverride) { [bool]$blockedOverride } else { [bool]$cur.blocked }
        $saveLeft = if ($null -ne $leftOverride) { [double]$leftOverride } else { [double]$win.Left }
        $saveTop = if ($null -ne $topOverride) { [double]$topOverride } elseif ($script:isCollapsed -and $script:isHoverExpanded -and $null -ne $script:hoverAnchorTop) { [double]$script:hoverAnchorTop } else { [double]$win.Top }
        $obj = [PSCustomObject]@{
            left = [Math]::Round($saveLeft, 0); top = [Math]::Round($saveTop, 0)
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
                    <Grid x:Name="WeeklyCollapsedPanel" Height="0" Opacity="0" VerticalAlignment="Center" HorizontalAlignment="Stretch">
                        <Grid.ColumnDefinitions>
                            <ColumnDefinition Width="48"/><ColumnDefinition Width="58"/><ColumnDefinition Width="*"/>
                        </Grid.ColumnDefinitions>
                        <TextBlock x:Name="WeeklyCompactLabelText" Grid.Column="0" Text="Week:" Foreground="#CBD5E1" FontSize="11" FontWeight="SemiBold" VerticalAlignment="Center"/>
                        <TextBlock x:Name="WeeklyCompactPctText" Grid.Column="1" Text="--.--%" Foreground="#22C55E" FontSize="11.5" FontWeight="Bold" HorizontalAlignment="Right" Margin="0,0,8,0" VerticalAlignment="Center"/>
                        <TextBlock x:Name="WeeklyCompactResetText" Grid.Column="2" Text="⏳ --" Foreground="#E2E8F0" FontSize="10.5" HorizontalAlignment="Left" VerticalAlignment="Center" TextTrimming="CharacterEllipsis"/>
                    </Grid>
                </Grid>
            </Border>

            <Button x:Name="ToggleCollapseBtn" HorizontalAlignment="Center" Width="56" Height="16" Margin="0" Cursor="Hand" ToolTip="Thu gọn / Mở rộng">
                <Button.Template>
                    <ControlTemplate TargetType="Button">
                        <Border Background="#01000000" Padding="4,0"><ContentPresenter HorizontalAlignment="Center" VerticalAlignment="Center"/></Border>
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
                    <Grid x:Name="FiveHCollapsedPanel" Height="0" Opacity="0" VerticalAlignment="Center" HorizontalAlignment="Stretch">
                        <Grid.ColumnDefinitions>
                            <ColumnDefinition Width="48"/><ColumnDefinition Width="58"/><ColumnDefinition Width="*"/>
                        </Grid.ColumnDefinitions>
                        <TextBlock x:Name="FiveHCompactLabelText" Grid.Column="0" Text="5-Hour:" Foreground="#CBD5E1" FontSize="11" FontWeight="SemiBold" VerticalAlignment="Center"/>
                        <TextBlock x:Name="FiveHCompactPctText" Grid.Column="1" Text="--.--%" Foreground="#22C55E" FontSize="11.5" FontWeight="Bold" HorizontalAlignment="Right" Margin="0,0,8,0" VerticalAlignment="Center"/>
                        <TextBlock x:Name="FiveHCompactResetText" Grid.Column="2" Text="⏳ --" Foreground="#E2E8F0" FontSize="10.5" HorizontalAlignment="Left" VerticalAlignment="Center" TextTrimming="CharacterEllipsis"/>
                    </Grid>
                </Grid>
            </Border>
        </StackPanel>
    </Border>
</Window>
"@

[xml]$xmlDoc = $xaml
$window = [Windows.Markup.XamlReader]::Load((New-Object System.Xml.XmlNodeReader $xmlDoc))
$ui = @{}
@('RootBorder','ErrorBox','ErrorText','WeeklyCard','FiveHCard','WeeklyExpandedPanel','WeeklyCollapsedPanel','WeeklyCompactLabelText','WeeklyCompactPctText','WeeklyCompactResetText',
  'WeeklyTitleText','WeeklyBadge','WeeklyBadgeText','WeeklyPctText','WeeklyBar','WeeklyResetText','ToggleCollapseBtn','ToggleArrowPath','ToggleArrowRotate',
  'FiveHTitleText','FiveHExpandedPanel','FiveHCollapsedPanel','FiveHCompactLabelText','FiveHCompactPctText','FiveHCompactResetText','FiveHBadge','FiveHBadgeText','FiveHPctText','FiveHBar','FiveHResetText'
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
    $ui['WeeklyCompactLabelText'].Text = $L.cw
    $ui['FiveHCompactLabelText'].Text = $L.cf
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
    $ui['RootBorder'].Padding = if ($collapsed) { [System.Windows.Thickness]::new(8, 5, 8, 5) } else { [System.Windows.Thickness]::new(8, 7, 8, 7) }
    foreach ($card in @($ui['WeeklyCard'], $ui['FiveHCard'])) {
        $card.Background = $bc.ConvertFromString($(if ($collapsed) { '#00000000' } else { $t.cb }))
        $card.BorderBrush = $bc.ConvertFromString($(if ($collapsed) { '#00000000' } else { $t.cbd }))
        $card.BorderThickness = [System.Windows.Thickness]::new($(if ($collapsed) { 0 } else { $t.cbt }))
        $card.Padding = if ($collapsed) { [System.Windows.Thickness]::new(0) } else { [System.Windows.ThicknessConverter]::new().ConvertFromString($t.cpad) }
    }
}

function Anim($target, $prop, [double]$to, [int]$ms = 220, [double]$from = [double]::NaN) {
    $ease = New-Object System.Windows.Media.Animation.CubicEase; $ease.EasingMode = [System.Windows.Media.Animation.EasingMode]::EaseInOut
    $a = New-Object System.Windows.Media.Animation.DoubleAnimation
    if (-not [double]::IsNaN($from)) { $a.From = $from }
    $a.To = $to; $a.Duration = [System.Windows.Duration]::new([TimeSpan]::FromMilliseconds($ms)); $a.EasingFunction = $ease
    $target.BeginAnimation($prop, $a)
}

function Clear-PosAnim {
    $l = $window.Left; $t = $window.Top
    $window.BeginAnimation([System.Windows.Window]::LeftProperty, $null)
    $window.BeginAnimation([System.Windows.Window]::TopProperty, $null)
    $window.Left = $l; $window.Top = $t
}

function Get-DpiScale {
    try {
        $src = [System.Windows.PresentationSource]::FromVisual($window)
        if ($src -and $src.CompositionTarget) {
            $m = $src.CompositionTarget.TransformToDevice
            if ($m.M11 -gt 0 -and $m.M22 -gt 0) { return @{ X = [double]$m.M11; Y = [double]$m.M22 } }
        }
    } catch {}
    return @{ X = 1.0; Y = 1.0 }
}

function Get-ScreenRectsPx {
    $list = @()
    try {
        foreach ($s in [System.Windows.Forms.Screen]::AllScreens) {
            $b = $s.Bounds
            $list += @{ Left = [double]$b.Left; Top = [double]$b.Top; Right = [double]$b.Right; Bottom = [double]$b.Bottom }
        }
    } catch {}
    if ($list.Count -eq 0) {
        $vl = [double][System.Windows.SystemParameters]::VirtualScreenLeft
        $vt = [double][System.Windows.SystemParameters]::VirtualScreenTop
        $list += @{ Left = $vl; Top = $vt; Right = $vl + [double][System.Windows.SystemParameters]::VirtualScreenWidth; Bottom = $vt + [double][System.Windows.SystemParameters]::VirtualScreenHeight }
    }
    return $list
}

function Get-ScreenRectsDip {
    $sc = Get-DpiScale
    return @(Get-ScreenRectsPx | ForEach-Object {
        @{ Left = $_.Left / $sc.X; Top = $_.Top / $sc.Y; Right = $_.Right / $sc.X; Bottom = $_.Bottom / $sc.Y }
    })
}

function Test-RectInScreens([double]$x, [double]$y, [double]$w, [double]$h, $rects) {
    $x2 = [Math]::Max($x, $x + $w - 1.0); $y2 = [Math]::Max($y, $y + $h - 1.0)
    $cx = $x + $w / 2.0; $cy = $y + $h / 2.0
    foreach ($pt in @(@($x,$y), @($x2,$y), @($x,$y2), @($x2,$y2), @($cx,$y), @($cx,$y2), @($x,$cy), @($x2,$cy))) {
        $inAny = $false
        foreach ($r in $rects) {
            if ($pt[0] -ge $r.Left -and $pt[0] -lt $r.Right -and $pt[1] -ge $r.Top -and $pt[1] -lt $r.Bottom) { $inAny = $true; break }
        }
        if (-not $inAny) { return $false }
    }
    return $true
}

function Get-NearestScreen([double]$cx, [double]$cy, $rects) {
    $best = $rects[0]; $bestD = [double]::PositiveInfinity
    foreach ($r in $rects) {
        if ($cx -ge $r.Left -and $cx -lt $r.Right -and $cy -ge $r.Top -and $cy -lt $r.Bottom) { return $r }
        $px = [Math]::Max($r.Left, [Math]::Min($r.Right, $cx))
        $py = [Math]::Max($r.Top, [Math]::Min($r.Bottom, $cy))
        $d = ($cx - $px) * ($cx - $px) + ($cy - $py) * ($cy - $py)
        if ($d -lt $bestD) { $bestD = $d; $best = $r }
    }
    return $best
}

function Clamp-RectToScreens([double]$x, [double]$y, [double]$w, [double]$h, $rects) {
    if (Test-RectInScreens $x $y $w $h $rects) { return @{ X = $x; Y = $y } }
    $scr = Get-NearestScreen ($x + $w / 2.0) ($y + $h / 2.0) $rects
    $x1 = [Math]::Max($scr.Left, [Math]::Min([Math]::Max($scr.Left, $scr.Right - $w), $x))
    $y1 = [Math]::Max($scr.Top, [Math]::Min([Math]::Max($scr.Top, $scr.Bottom - $h), $y))
    if (Test-RectInScreens $x $y1 $w $h $rects) { return @{ X = $x; Y = $y1 } }
    if (Test-RectInScreens $x1 $y $w $h $rects) { return @{ X = $x1; Y = $y } }
    return @{ X = $x1; Y = $y1 }
}

function Clamp-DipRectToScreens([double]$x, [double]$y, [double]$w, [double]$h) {
    return Clamp-RectToScreens $x $y $w $h (Get-ScreenRectsDip)
}

function Get-ErrExtraHeight {
    if ($ui['ErrorBox'].Visibility -eq 'Visible' -and $ui['ErrorBox'].ActualHeight -gt 0) { return [double]$ui['ErrorBox'].ActualHeight + 4.0 }
    return 0.0
}

function Get-TargetHeight([bool]$collapsed, [bool]$hoverOpen = $false) {
    $op = $script:currentBgOpacity; $rbt = if ($op -le 0) { 0.0 } else { 2.0 }
    if ($collapsed) {
        return $rbt + 10.0 + (2.0 * $COL_H) + $(if ($hoverOpen) { $BTN_EXP_H } else { $BTN_REST_H }) + (Get-ErrExtraHeight)
    }
    $cardChrome = if ($op -le 0) { 0.0 } elseif ($op -ge 100) { 12.0 } else { 8.0 }
    return $rbt + 14.0 + (2.0 * ($EXP_H + $cardChrome)) + $BTN_EXP_H + (Get-ErrExtraHeight)
}

function Test-AnchorBottom([double]$top, [double]$h, $scr) {
    return (($scr.Bottom - ($top + $h)) -lt ($top - $scr.Top))
}

function Update-ArrowAngle([bool]$animate = $false) {
    $curW = if ($window.ActualWidth -gt 0) { $window.ActualWidth } elseif ($script:isCollapsed) { $COL_W } else { $EXP_W }
    $curH = if ($window.ActualHeight -gt 0) { $window.ActualHeight } else { Get-TargetHeight $script:isCollapsed $script:isHoverExpanded }
    $scr = Get-NearestScreen ($window.Left + $curW / 2.0) ($window.Top + $curH / 2.0) (Get-ScreenRectsDip)
    $ab = Test-AnchorBottom $window.Top $curH $scr
    $angle = if ($script:isCollapsed -xor $ab) { 180.0 } else { 0.0 }
    if ($animate) {
        Anim $ui['ToggleArrowRotate'] ([System.Windows.Media.RotateTransform]::AngleProperty) $angle 220
    } else {
        $ui['ToggleArrowRotate'].BeginAnimation([System.Windows.Media.RotateTransform]::AngleProperty, $null)
        $ui['ToggleArrowRotate'].Angle = $angle
    }
}

$script:isHoverExpanded = $false
$script:hoverAnchorTop = $null
$script:animUntil = [DateTime]::MinValue
$script:dragScreenRectsPx = $null
$script:hwndSource = $null
$hoverLeaveTimer = New-Object System.Windows.Threading.DispatcherTimer
$hoverLeaveTimer.Interval = [TimeSpan]::FromMilliseconds(160)
$hoverLeaveTimer.Add_Tick({
    $hoverLeaveTimer.Stop()
    if ($script:isCollapsed -and -not $ui['RootBorder'].IsMouseOver) { Set-CollapsedHover $false $true }
})

function Set-CollapsedHover([bool]$show, [bool]$animate = $true, [bool]$shiftTop = $true) {
    $btn = $ui['ToggleCollapseBtn']; $arr = $ui['ToggleArrowPath']
    $wasHover = $script:isHoverExpanded
    if (-not $script:isCollapsed) {
        $script:isHoverExpanded = $false; $btn.IsHitTestVisible = $true
        $h = $BTN_EXP_H; $o = 0.52
    } else {
        $script:isHoverExpanded = $show; $btn.IsHitTestVisible = $show
        $h = if ($show) { $BTN_EXP_H } else { $BTN_REST_H }
        $o = if ($show) { 0.72 } else { 0.0 }
    }
    if ($animate) {
        Anim $btn ([System.Windows.FrameworkElement]::HeightProperty) $h 160
        Anim $arr ([System.Windows.UIElement]::OpacityProperty) $o 140
    } else {
        $btn.BeginAnimation([System.Windows.FrameworkElement]::HeightProperty, $null)
        $arr.BeginAnimation([System.Windows.UIElement]::OpacityProperty, $null)
        $btn.Height = $h; $arr.Opacity = $o
    }
    if ($script:isCollapsed -and $shiftTop -and $show -ne $wasHover) {
        $curW = if ($window.ActualWidth -gt 0) { $window.ActualWidth } else { $COL_W }
        $curH = Get-TargetHeight $true $wasHover
        $targetH = Get-TargetHeight $true $show
        $scr = Get-NearestScreen ($window.Left + $curW / 2.0) ($window.Top + $curH / 2.0) (Get-ScreenRectsDip)
        $ab = Test-AnchorBottom $window.Top $curH $scr
        if ($show) {
            $script:hoverAnchorTop = $window.Top
            $rawTop = if ($ab) { $window.Top - ($BTN_EXP_H - $BTN_REST_H) } else { $window.Top }
        } else {
            $rawTop = if ($null -ne $script:hoverAnchorTop) { [double]$script:hoverAnchorTop } elseif ($ab) { $window.Top + ($BTN_EXP_H - $BTN_REST_H) } else { $window.Top }
            $script:hoverAnchorTop = $null
        }
        $cl = Clamp-DipRectToScreens $window.Left $rawTop $curW $targetH
        if ([Math]::Abs($cl.Y - $window.Top) -gt 0.1) {
            if ($animate) {
                $script:animUntil = [DateTime]::UtcNow.AddMilliseconds(200)
                Anim $window ([System.Windows.Window]::TopProperty) $cl.Y 160 $window.Top
            } else {
                Clear-PosAnim; $window.Top = $cl.Y
            }
        }
    }
}

function Set-Collapse([bool]$collapse, [bool]$animate) {
    $wasCollapsed = $script:isCollapsed; $wasHover = $script:isHoverExpanded
    $script:isCollapsed = $collapse; $script:hoverAnchorTop = $null; $hoverLeaveTimer.Stop()
    Set-CollapsedHover $false $animate $false
    $curW = if ($window.ActualWidth -gt 0) { $window.ActualWidth } else { if ($wasCollapsed) { $COL_W } else { $EXP_W } }
    $curH = if ($window.ActualHeight -gt 0) { $window.ActualHeight } else { Get-TargetHeight $wasCollapsed $wasHover }
    $targetW = if ($collapse) { $COL_W } else { $EXP_W }
    $targetH = Get-TargetHeight $collapse $false
    $rects = Get-ScreenRectsDip
    $scr = Get-NearestScreen ($window.Left + $curW / 2.0) ($window.Top + $curH / 2.0) $rects
    $distL = $window.Left - $scr.Left; $distR = $scr.Right - ($window.Left + $curW)
    if ([Math]::Abs($distL - $distR) -le 40.0) { $rawLeft = $window.Left + ($curW - $targetW) / 2.0 }
    elseif ($distR -lt $distL) { $rawLeft = $window.Left + ($curW - $targetW) }
    else { $rawLeft = $window.Left }
    $ab = Test-AnchorBottom $window.Top $curH $scr
    $rawTop = if ($ab) { $window.Top + ($curH - $targetH) } else { $window.Top }
    $cl = Clamp-RectToScreens $rawLeft $rawTop $targetW $targetH $rects
    $targetLeft = $cl.X; $targetTop = $cl.Y
    $angle = if ($collapse -xor $ab) { 180.0 } else { 0.0 }
    $instantChromeDelta = if ($wasCollapsed -ne $collapse) { (if ($script:currentBgOpacity -le 0) { 4.0 } elseif ($script:currentBgOpacity -ge 100) { 28.0 } else { 20.0 }) * $(if ($collapse) { 1.0 } else { -1.0 }) } else { 0.0 }
    $pairs = @(
        @($ui['WeeklyExpandedPanel'], $(if ($collapse) { 0.0 } else { $EXP_H }), $(if ($collapse) { 0.0 } else { 1.0 })),
        @($ui['FiveHExpandedPanel'],  $(if ($collapse) { 0.0 } else { $EXP_H }), $(if ($collapse) { 0.0 } else { 1.0 })),
        @($ui['WeeklyCollapsedPanel'], $(if ($collapse) { $COL_H } else { 0.0 }), $(if ($collapse) { 1.0 } else { 0.0 })),
        @($ui['FiveHCollapsedPanel'],  $(if ($collapse) { $COL_H } else { 0.0 }), $(if ($collapse) { 1.0 } else { 0.0 }))
    )

    Apply-Bg $script:currentBgOpacity $collapse
    if ($animate) {
        $script:animUntil = [DateTime]::UtcNow.AddMilliseconds(260)
        Anim $window ([System.Windows.Window]::WidthProperty) $targetW 220
        Anim $window ([System.Windows.Window]::LeftProperty) $targetLeft 220 $window.Left
        $startTop = if ($ab) { $window.Top + $instantChromeDelta } else { $window.Top }
        Anim $window ([System.Windows.Window]::TopProperty) $targetTop 220 $startTop
        Anim $ui['ToggleArrowRotate'] ([System.Windows.Media.RotateTransform]::AngleProperty) $angle 220
        foreach ($p in $pairs) {
            Anim $p[0] ([System.Windows.FrameworkElement]::HeightProperty) $p[1] 220
            Anim $p[0] ([System.Windows.UIElement]::OpacityProperty) $p[2] 180
        }
        Save-State $window $collapse $null $targetLeft $targetTop
    } else {
        Clear-PosAnim
        $window.Width = $targetW; $window.Left = $targetLeft; $window.Top = $targetTop
        $ui['ToggleArrowRotate'].BeginAnimation([System.Windows.Media.RotateTransform]::AngleProperty, $null)
        $ui['ToggleArrowRotate'].Angle = $angle
        foreach ($p in $pairs) { $p[0].Height = $p[1]; $p[0].Opacity = $p[2] }
    }
}

if (-not ('VestormerMoveClamp' -as [type])) {
    Add-Type -ReferencedAssemblies PresentationCore, WindowsBase, System.Windows.Forms, System.Drawing -TypeDefinition @"
using System;
using System.Drawing;
using System.Runtime.InteropServices;
using System.Windows.Forms;
using System.Windows.Interop;

public static class VestormerMoveClamp {
    private static int[] _rects;
    public static void SetScreens(int[] flatRects) { _rects = flatRects; }
    private static bool InAny(int px, int py, int[] r) {
        for (int i = 0; i < r.Length; i += 4) {
            if (px >= r[i] && px < r[i + 2] && py >= r[i + 1] && py < r[i + 3]) return true;
        }
        return false;
    }
    private static bool AllIn(int x, int y, int w, int h, int[] r) {
        int x2 = Math.Max(x, x + w - 1), y2 = Math.Max(y, y + h - 1);
        int cx = x + (w / 2), cy = y + (h / 2);
        return InAny(x, y, r) && InAny(x2, y, r) && InAny(x, y2, r) && InAny(x2, y2, r)
            && InAny(cx, y, r) && InAny(cx, y2, r) && InAny(x, cy, r) && InAny(x2, cy, r);
    }
    private static int[] CurrentRects() {
        if (_rects != null && _rects.Length >= 4) return _rects;
        Screen[] sc = Screen.AllScreens;
        if (sc == null || sc.Length == 0) return null;
        int[] r = new int[sc.Length * 4];
        for (int i = 0; i < sc.Length; i++) {
            Rectangle b = sc[i].Bounds;
            r[i * 4] = b.Left; r[i * 4 + 1] = b.Top; r[i * 4 + 2] = b.Right; r[i * 4 + 3] = b.Bottom;
        }
        return r;
    }
    public static bool Clamp(int x, int y, int w, int h, int[] r, out int ox, out int oy) {
        ox = x; oy = y;
        if (r == null || r.Length < 4 || AllIn(x, y, w, h, r)) return false;
        int cx = x + (w / 2), cy = y + (h / 2);
        int best = 0; double bestD = double.MaxValue;
        for (int i = 0; i < r.Length; i += 4) {
            int qx = Math.Max(r[i], Math.Min(r[i + 2], cx));
            int qy = Math.Max(r[i + 1], Math.Min(r[i + 3], cy));
            double d = (double)(cx - qx) * (cx - qx) + (double)(cy - qy) * (cy - qy);
            if (d < bestD) { bestD = d; best = i; }
        }
        int x1 = Math.Max(r[best], Math.Min(Math.Max(r[best], r[best + 2] - w), x));
        int y1 = Math.Max(r[best + 1], Math.Min(Math.Max(r[best + 1], r[best + 3] - h), y));
        if (AllIn(x, y1, w, h, r)) { ox = x; oy = y1; }
        else if (AllIn(x1, y, w, h, r)) { ox = x1; oy = y; }
        else { ox = x1; oy = y1; }
        return ox != x || oy != y;
    }
    public static IntPtr HookProc(IntPtr hwnd, int msg, IntPtr wParam, IntPtr lParam, ref bool handled) {
        if (msg == 0x0216 && lParam != IntPtr.Zero) {
            int l = Marshal.ReadInt32(lParam, 0);
            int t = Marshal.ReadInt32(lParam, 4);
            int rr = Marshal.ReadInt32(lParam, 8);
            int b = Marshal.ReadInt32(lParam, 12);
            int w = rr - l, h = b - t;
            int ox, oy;
            if (w > 0 && h > 0 && Clamp(l, t, w, h, CurrentRects(), out ox, out oy)) {
                Marshal.WriteInt32(lParam, 0, ox);
                Marshal.WriteInt32(lParam, 4, oy);
                Marshal.WriteInt32(lParam, 8, ox + w);
                Marshal.WriteInt32(lParam, 12, oy + h);
                handled = true;
                return new IntPtr(1);
            }
        }
        return IntPtr.Zero;
    }
    [StructLayout(LayoutKind.Sequential)]
    private struct RECT { public int Left, Top, Right, Bottom; }
    [DllImport("user32.dll")] private static extern bool GetWindowRect(IntPtr hWnd, out RECT r);
    [DllImport("user32.dll")] private static extern IntPtr GetWindow(IntPtr hWnd, uint uCmd);
    [DllImport("user32.dll", CharSet = CharSet.Auto)] private static extern int GetClassName(IntPtr hWnd, System.Text.StringBuilder s, int max);
    [DllImport("user32.dll")] private static extern bool IsWindowVisible(IntPtr hWnd);
    [DllImport("user32.dll")] private static extern bool SetWindowPos(IntPtr hWnd, IntPtr after, int x, int y, int cx, int cy, uint flags);
    private static bool Overlaps(RECT a, RECT b) {
        return a.Left < b.Right && a.Right > b.Left && a.Top < b.Bottom && a.Bottom > b.Top;
    }
    public static bool EnsureAboveTaskbar(IntPtr hwnd) {
        if (hwnd == IntPtr.Zero) return false;
        RECT wr;
        if (!GetWindowRect(hwnd, out wr)) return false;
        System.Text.StringBuilder sb = new System.Text.StringBuilder(64);
        IntPtr targetTray = IntPtr.Zero;
        IntPtr cur = GetWindow(hwnd, 3);
        int guard = 0;
        while (cur != IntPtr.Zero && guard++ < 512) {
            if (IsWindowVisible(cur)) {
                sb.Length = 0;
                if (GetClassName(cur, sb, sb.Capacity) > 0) {
                    string cls = sb.ToString();
                    if (cls == "Shell_TrayWnd" || cls == "Shell_SecondaryTrayWnd") {
                        RECT tr;
                        if (GetWindowRect(cur, out tr) && Overlaps(wr, tr)) targetTray = cur;
                    }
                }
            }
            cur = GetWindow(cur, 3);
        }
        if (targetTray == IntPtr.Zero) return false;
        IntPtr above = GetWindow(targetTray, 3);
        IntPtr insertAfter = (above != IntPtr.Zero && above != hwnd) ? above : new IntPtr(-1);
        return SetWindowPos(hwnd, insertAfter, 0, 0, 0, 0, 0x0013);
    }
    public static HwndSourceHook CreateHook() { return new HwndSourceHook(HookProc); }
}
"@
}
$script:wndHook = [VestormerMoveClamp]::CreateHook()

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
$ui['ToggleCollapseBtn'].Add_MouseEnter({ if (-not $script:isCollapsed -or $script:isHoverExpanded) { Anim $ui['ToggleArrowPath'] ([System.Windows.UIElement]::OpacityProperty) 1.0 120 } })
$ui['ToggleCollapseBtn'].Add_MouseLeave({
    if (-not $script:isCollapsed) { Anim $ui['ToggleArrowPath'] ([System.Windows.UIElement]::OpacityProperty) 0.52 180 }
    elseif ($script:isHoverExpanded) { Anim $ui['ToggleArrowPath'] ([System.Windows.UIElement]::OpacityProperty) 0.72 180 }
})
$ui['RootBorder'].Add_MouseEnter({
    $hoverLeaveTimer.Stop()
    if ($script:isCollapsed -and -not $script:isHoverExpanded) { Set-CollapsedHover $true $true }
})
$ui['RootBorder'].Add_MouseLeave({
    if ($script:isCollapsed) { $hoverLeaveTimer.Stop(); $hoverLeaveTimer.Start() }
})
$ui['RootBorder'].Add_MouseLeftButtonDown({
    if ($_.ChangedButton -eq 'Left') {
        $hoverLeaveTimer.Stop()
        Clear-PosAnim
        $script:dragScreenRectsPx = Get-ScreenRectsPx
        $flat = [int[]]($script:dragScreenRectsPx | ForEach-Object { [int]$_.Left; [int]$_.Top; [int]$_.Right; [int]$_.Bottom })
        [VestormerMoveClamp]::SetScreens($flat)
        try {
            $window.DragMove()
        } catch {} finally {
            [VestormerMoveClamp]::SetScreens($null)
            $script:dragScreenRectsPx = $null
        }
        $curW = if ($window.ActualWidth -gt 0) { $window.ActualWidth } elseif ($script:isCollapsed) { $COL_W } else { $EXP_W }
        $curH = if ($window.ActualHeight -gt 0) { $window.ActualHeight } else { Get-TargetHeight $script:isCollapsed $script:isHoverExpanded }
        $cl = Clamp-DipRectToScreens $window.Left $window.Top $curW $curH
        if ([Math]::Abs($cl.X - $window.Left) -gt 0.5 -or [Math]::Abs($cl.Y - $window.Top) -gt 0.5) {
            $window.Left = $cl.X; $window.Top = $cl.Y
        }
        if ($script:isCollapsed -and $script:isHoverExpanded) {
            $scr = Get-NearestScreen ($window.Left + $curW / 2.0) ($window.Top + $curH / 2.0) (Get-ScreenRectsDip)
            $script:hoverAnchorTop = if (Test-AnchorBottom $window.Top $curH $scr) { $window.Top + ($BTN_EXP_H - $BTN_REST_H) } else { $window.Top }
        }
        Update-ArrowAngle $false
        if ($script:hwndSource) { [void][VestormerMoveClamp]::EnsureAboveTaskbar($script:hwndSource.Handle) }
        Save-State $window $script:isCollapsed
    }
})

$window.Add_SourceInitialized({
    $script:hwndSource = [System.Windows.Interop.HwndSource]::FromVisual($window)
    if ($script:hwndSource -and $script:wndHook) { $script:hwndSource.AddHook($script:wndHook) }
})

$window.Add_SizeChanged({
    if ([DateTime]::UtcNow -ge $script:animUntil -and $window.ActualWidth -gt 0 -and $window.ActualHeight -gt 0) {
        $cl = Clamp-DipRectToScreens $window.Left $window.Top $window.ActualWidth $window.ActualHeight
        if ([Math]::Abs($cl.X - $window.Left) -gt 0.5 -or [Math]::Abs($cl.Y - $window.Top) -gt 0.5) {
            Clear-PosAnim; $window.Left = $cl.X; $window.Top = $cl.Y
        }
    }
})

$syncHash = [hashtable]::Synchronized(@{ LatestPayload = $null; LastError = $null; Fetching = $false; FreeCount = 0 })
$fetchScript = {
    param($sync, $agyRootPath)
    $sync.Fetching = $true
    try {
        [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
        $listenPorts = @{}
        try {
            foreach ($lep in [System.Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners()) {
                $listenPorts[[int]$lep.Port] = $true
            }
        } catch {}
        $loopbackBase = ('http' + '://') + (('127','0','0','1') -join '.')
        $toRow = {
            param($w)
            if ($w -and $w.available) {
                [PSCustomObject]@{ Available = $true; Pct = [double]$w.remainingPercentage; ResetIso = "$($w.resetTimeIso)" }
            }
        }
        $bridgePoll = $null
        if ($listenPorts.ContainsKey(4415)) {
            try { $bridgePoll = Invoke-RestMethod -Uri "${loopbackBase}:4415/api/poll" -TimeoutSec 4 -ErrorAction Stop } catch {}
        }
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
            (Get-ChildItem -Path (Join-Path $agyRootPath "antigravity-cli\daemon") -Filter "cli_*.json" -ErrorAction SilentlyContinue),
            (Get-ChildItem -Path (Join-Path $agyRootPath "antigravity-cli\daemon") -Filter "hub_*.json" -ErrorAction SilentlyContinue)
        ) | ForEach-Object { $_ } | Where-Object { $_ } | Sort-Object LastWriteTime -Descending
        $candidates = @()
        foreach ($h in $hubs) {
            try {
                $info = Get-Content $h.FullName -Raw -Encoding UTF8 | ConvertFrom-Json
                if ($info.httpPort -and $info.csrfToken -and $info.pid -and $alive.ContainsKey([int]$info.pid) -and $listenPorts.ContainsKey([int]$info.httpPort)) {
                    $candidates += $info
                    if ($candidates.Count -ge 8) { break }
                }
            } catch {}
        }
        if ($candidates.Count -eq 0) { throw "ERR_NO_PROC" }

        $summary = $null; $lastErr = $null
        foreach ($ep in $candidates) {
            try {
                $hdr = @{ "Content-Type" = "application/json"; "x-codeium-csrf-token" = "$($ep.csrfToken)" }
                $summary = Invoke-RestMethod -Uri "${loopbackBase}:$($ep.httpPort)/exa.language_server_pb.LanguageServerService/RetrieveUserQuotaSummary" -Method Post -Headers $hdr -Body '{"forceRefresh":true}' -TimeoutSec 5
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
            $ui["$($prefix)CompactResetText"].Text = "⏳ --"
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
    if ($ui["$($prefix)CompactResetText"].Text -ne $cd) { $ui["$($prefix)CompactResetText"].Text = $cd }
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
    if ($script:hwndSource) { [void][VestormerMoveClamp]::EnsureAboveTaskbar($script:hwndSource.Handle) }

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

$window.Add_Loaded({
    try {
        $pidDir = Split-Path $pidFile -Parent
        if (-not (Test-Path $pidDir)) { New-Item -ItemType Directory -Path $pidDir -Force | Out-Null }
        [System.IO.File]::WriteAllText($pidFile, "$PID", (New-Object System.Text.UTF8Encoding($false)))
    } catch {}
    Apply-Bg $script:currentBgOpacity $script:isCollapsed
    $initW = if ($window.ActualWidth -gt 0) { $window.ActualWidth } elseif ($script:isCollapsed) { $COL_W } else { $EXP_W }
    $initH = if ($window.ActualHeight -gt 0) { $window.ActualHeight } else { Get-TargetHeight $script:isCollapsed $false }
    $wa0 = [System.Windows.SystemParameters]::WorkArea
    $rawL = if ([double]::IsNaN($state.left)) { $wa0.Right - $initW - 16 } else { [double]$state.left }
    $rawT = if ([double]::IsNaN($state.left)) { $wa0.Top + 14 } else { [double]$state.top }
    $cl0 = Clamp-DipRectToScreens $rawL $rawT $initW $initH
    $window.Left = $cl0.X; $window.Top = $cl0.Y
    Update-ArrowAngle $false
    if ($script:hwndSource) { [void][VestormerMoveClamp]::EnsureAboveTaskbar($script:hwndSource.Handle) }
    Start-Fetch; $uiTimer.Start(); $pollTimer.Start()
})
$window.Add_Closed({
    $hoverLeaveTimer.Stop(); $uiTimer.Stop(); $pollTimer.Stop()
    try { if ($script:hwndSource -and $script:wndHook) { $script:hwndSource.RemoveHook($script:wndHook); $script:hwndSource = $null } } catch {}
    try {
        if ((Test-Path $pidFile) -and (Get-Content -LiteralPath $pidFile -Raw -ErrorAction Stop).Trim() -eq "$PID") {
            Remove-Item -LiteralPath $pidFile -Force -ErrorAction SilentlyContinue
        }
    } catch {}
    try { if ($null -ne $script:activePs) { $script:activePs.Stop(); $script:activePs.Dispose() } } catch {}
    try { $runspacePool.Close(); $runspacePool.Dispose() } catch {}
    try { $mutex.ReleaseMutex(); $mutex.Dispose() } catch {}
})
[void]$window.ShowDialog()
