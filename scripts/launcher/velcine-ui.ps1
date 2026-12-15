param(
    [string]$RootDir = ""
)

Add-Type -AssemblyName PresentationFramework, PresentationCore, WindowsBase, System.Windows.Forms

if (-not $RootDir) {
    $RootDir = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
}
$DaemonScript = Join-Path $PSScriptRoot "velcine-daemon.ps1"
$DiagScript = Join-Path $PSScriptRoot "velcine-diagnostics.ps1"
$LogDir = Join-Path $RootDir "logs\launcher"
New-Item -ItemType Directory -Force -Path $LogDir | Out-Null
$StateFile = Join-Path $LogDir "state.json"
$ConfigFile = Join-Path $LogDir "config.json"
$DiagFile = Join-Path $LogDir "diagnostics.json"

[xml]$xaml = @"
<Window xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation"
        xmlns:x="http://schemas.microsoft.com/winfx/2006/xaml"
        Title="VelCine Controller"
        Width="660" Height="535" MinWidth="600" MinHeight="470"
        WindowStartupLocation="CenterScreen"
        Background="#08090C" Foreground="#F4F1EA"
        FontFamily="Segoe UI">
  <Window.Resources>
    <Style TargetType="TabItem">
      <Setter Property="Foreground" Value="#8E95A5"/>
      <Setter Property="Background" Value="#12151C"/>
      <Setter Property="Padding" Value="12,6"/>
      <Setter Property="FontSize" Value="12"/>
      <Setter Property="FontWeight" Value="SemiBold"/>
      <Setter Property="Template">
        <Setter.Value>
          <ControlTemplate TargetType="TabItem">
            <Border x:Name="Bd" Background="#12151C" BorderBrush="#232836" BorderThickness="1,1,1,0" CornerRadius="6,6,0,0" Padding="{TemplateBinding Padding}" Margin="0,0,3,0">
              <ContentPresenter ContentSource="Header" HorizontalAlignment="Center" VerticalAlignment="Center"/>
            </Border>
            <ControlTemplate.Triggers>
              <Trigger Property="IsSelected" Value="True">
                <Setter TargetName="Bd" Property="Background" Value="#1F2533"/>
                <Setter TargetName="Bd" Property="BorderBrush" Value="#F59E0B"/>
                <Setter Property="Foreground" Value="#F59E0B"/>
              </Trigger>
              <Trigger Property="IsMouseOver" Value="True">
                <Setter Property="Foreground" Value="#F4F1EA"/>
              </Trigger>
            </ControlTemplate.Triggers>
          </ControlTemplate>
        </Setter.Value>
      </Setter>
    </Style>
    <Style TargetType="Button">
      <Setter Property="Foreground" Value="#F4F1EA"/>
      <Setter Property="Background" Value="#181C26"/>
      <Setter Property="BorderBrush" Value="#2A3040"/>
      <Setter Property="BorderThickness" Value="1"/>
      <Setter Property="Padding" Value="10,6"/>
      <Setter Property="FontSize" Value="12"/>
      <Setter Property="FontWeight" Value="SemiBold"/>
      <Setter Property="Cursor" Value="Hand"/>
      <Setter Property="Template">
        <Setter.Value>
          <ControlTemplate TargetType="Button">
            <Border Background="{TemplateBinding Background}" BorderBrush="{TemplateBinding BorderBrush}"
                    BorderThickness="{TemplateBinding BorderThickness}" CornerRadius="8" Padding="{TemplateBinding Padding}">
              <ContentPresenter HorizontalAlignment="Center" VerticalAlignment="Center"/>
            </Border>
          </ControlTemplate>
        </Setter.Value>
      </Setter>
    </Style>
  </Window.Resources>

  <Grid Margin="14">
    <Grid.RowDefinitions>
      <RowDefinition Height="Auto"/>
      <RowDefinition Height="Auto"/>
      <RowDefinition Height="Auto"/>
      <RowDefinition Height="*"/>
      <RowDefinition Height="Auto"/>
    </Grid.RowDefinitions>

    <!-- Header -->
    <Grid Grid.Row="0" Margin="0,0,0,10">
      <Grid.ColumnDefinitions>
        <ColumnDefinition Width="*"/>
        <ColumnDefinition Width="Auto"/>
      </Grid.ColumnDefinitions>
      <StackPanel Orientation="Vertical">
        <TextBlock Text="VelCine Background Controller" FontSize="17" FontWeight="Bold" Foreground="#F4F1EA"/>
        <TextBlock Text="Closing this window leaves background services running until Stop is clicked." FontSize="11" Foreground="#8E95A5"/>
      </StackPanel>
      <Border x:Name="StatusBadge" Grid.Column="1" VerticalAlignment="Center" CornerRadius="12" Padding="12,5" Background="#1F2430" BorderBrush="#333B4D" BorderThickness="1">
        <TextBlock x:Name="StatusBadgeText" Text="STOPPED" FontSize="11" FontWeight="Bold" Foreground="#9CA3AF"/>
      </Border>
    </Grid>

    <!-- Global URL Bar -->
    <Border Grid.Row="1" Background="#12151C" BorderBrush="#232836" BorderThickness="1" CornerRadius="10" Padding="10" Margin="0,0,0,10">
      <Grid>
        <Grid.ColumnDefinitions>
          <ColumnDefinition Width="Auto"/>
          <ColumnDefinition Width="*"/>
          <ColumnDefinition Width="Auto"/>
          <ColumnDefinition Width="Auto"/>
        </Grid.ColumnDefinitions>
        <TextBlock Text="Global URL:" VerticalAlignment="Center" FontSize="11" FontWeight="SemiBold" Foreground="#F59E0B" Margin="0,0,8,0"/>
        <TextBox x:Name="GlobalUrlBox" Grid.Column="1" IsReadOnly="True" Text="Not running yet"
                 Background="#08090C" Foreground="#F4F1EA" BorderBrush="#2A3040" Padding="7,4" FontFamily="Consolas" FontSize="11" VerticalContentAlignment="Center"/>
        <Button x:Name="CopyUrlBtn" Grid.Column="2" Content="Copy URL" Margin="6,0,0,0" Background="#1E2432"/>
        <Button x:Name="OpenUrlBtn" Grid.Column="3" Content="Open" Margin="6,0,0,0" Background="#E11D48" BorderBrush="#E11D48"/>
      </Grid>
    </Border>

    <!-- Controls -->
    <WrapPanel Grid.Row="2" Margin="0,0,0,10">
      <Button x:Name="StartBtn" Content="Start" Width="80" Margin="0,0,6,4" Background="#10B981" BorderBrush="#10B981" Foreground="#08090C"/>
      <Button x:Name="RestartBtn" Content="Restart" Width="82" Margin="0,0,6,4" Background="#F59E0B" BorderBrush="#F59E0B" Foreground="#08090C"/>
      <Button x:Name="StopBtn" Content="Stop" Width="76" Margin="0,0,6,4" Background="#E11D48" BorderBrush="#E11D48"/>
      <Button x:Name="CheckBtn" Content="Check APIs &amp; Code" Margin="0,0,6,4" Background="#181C26"/>
      <Button x:Name="HostSettingsBtn" Content="Host Settings" Margin="0,0,6,4" Background="#181C26"/>
      <Button x:Name="HistoryBtn" Content="View Log History" Margin="0,0,0,4" Background="#181C26"/>
    </WrapPanel>

    <!-- Tabs -->
    <TabControl x:Name="MainTabs" Grid.Row="3" Background="#12151C" BorderBrush="#232836" Foreground="#F4F1EA">
      <TabItem Header="Overview &amp; Services" Background="#12151C" Foreground="#F4F1EA">
        <TextBox x:Name="OverviewText" IsReadOnly="True" TextWrapping="Wrap" VerticalScrollBarVisibility="Auto"
                 Background="#0D0F14" Foreground="#F4F1EA" BorderThickness="0" Padding="10" FontFamily="Consolas" FontSize="11.5"/>
      </TabItem>
      <TabItem Header="APIs &amp; Code Errors" Background="#12151C" Foreground="#F4F1EA">
        <TextBox x:Name="DiagnosticsText" IsReadOnly="True" TextWrapping="Wrap" VerticalScrollBarVisibility="Auto"
                 Background="#0D0F14" Foreground="#F4F1EA" BorderThickness="0" Padding="10" FontFamily="Consolas" FontSize="11.5"/>
      </TabItem>
      <TabItem Header="Log History" Background="#12151C" Foreground="#F4F1EA">
        <Grid Background="#0D0F14">
          <Grid.RowDefinitions>
            <RowDefinition Height="Auto"/>
            <RowDefinition Height="*"/>
          </Grid.RowDefinitions>
          <StackPanel Orientation="Horizontal" Margin="8,6">
            <ComboBox x:Name="LogSelectCombo" Width="210" Background="#181C26" Foreground="#08090C" FontSize="11" Margin="0,0,8,0">
              <ComboBoxItem Content="session-history.log" IsSelected="True"/>
              <ComboBoxItem Content="errors-history.log"/>
              <ComboBoxItem Content="bridge.err.log"/>
              <ComboBoxItem Content="web.err.log"/>
              <ComboBoxItem Content="engine.err.log"/>
              <ComboBoxItem Content="ml.err.log"/>
              <ComboBoxItem Content="tunnel.err.log"/>
            </ComboBox>
            <Button x:Name="RefreshLogBtn" Content="Refresh Log" Padding="8,4" FontSize="11"/>
          </StackPanel>
          <TextBox x:Name="HistoryLogText" Grid.Row="1" IsReadOnly="True" TextWrapping="Wrap" VerticalScrollBarVisibility="Auto"
                   Background="#08090C" Foreground="#CBD5E1" BorderThickness="0" Padding="10" FontFamily="Consolas" FontSize="11"/>
        </Grid>
      </TabItem>
      <TabItem Header="Host Settings" Background="#12151C" Foreground="#F4F1EA">
        <ScrollViewer VerticalScrollBarVisibility="Auto" Background="#0D0F14">
          <StackPanel Margin="12">
            <TextBlock Text="Global URL Host Mode" FontSize="12" FontWeight="SemiBold" Foreground="#F59E0B" Margin="0,0,0,4"/>
            <ComboBox x:Name="HostModeCombo" Background="#181C26" Foreground="#08090C" FontSize="12" Margin="0,0,0,10">
              <ComboBoxItem Tag="quick-tunnel" Content="Quick Tunnel (Random trycloudflare.com URL)" IsSelected="True"/>
              <ComboBoxItem Tag="named-tunnel" Content="Named Cloudflare Tunnel (Custom Domain)"/>
              <ComboBoxItem Tag="custom-url" Content="Custom Public Host URL (External / Reverse Proxy)"/>
              <ComboBoxItem Tag="local-only" Content="Local Only (http://localhost:5173, No Tunnel)"/>
            </ComboBox>

            <TextBlock Text="Custom Global Host URL (for Named Tunnel or Custom URL mode)" FontSize="11" Foreground="#CBD5E1" Margin="0,0,0,4"/>
            <TextBox x:Name="CustomHostUrlBox" Background="#08090C" Foreground="#F4F1EA" BorderBrush="#2A3040" Padding="7,5" FontFamily="Consolas" FontSize="11.5" Margin="0,0,0,10"/>

            <TextBlock Text="Cloudflare Tunnel Name or Token (Named Tunnel mode only, stored locally)" FontSize="11" Foreground="#CBD5E1" Margin="0,0,0,4"/>
            <PasswordBox x:Name="TunnelTokenBox" Background="#08090C" Foreground="#F4F1EA" BorderBrush="#2A3040" Padding="7,5" FontFamily="Consolas" FontSize="11.5" Margin="0,0,0,10"/>

            <TextBlock Text="Local Web Port (default: 5173)" FontSize="11" Foreground="#CBD5E1" Margin="0,0,0,4"/>
            <TextBox x:Name="TargetPortBox" Text="5173" Width="100" HorizontalAlignment="Left" Background="#08090C" Foreground="#F4F1EA" BorderBrush="#2A3040" Padding="7,5" FontFamily="Consolas" FontSize="11.5" Margin="0,0,0,12"/>

            <StackPanel Orientation="Horizontal">
              <Button x:Name="SaveHostBtn" Content="Save Host Settings" Background="#10B981" BorderBrush="#10B981" Foreground="#08090C" Margin="0,0,8,0"/>
              <Button x:Name="SaveAndRestartBtn" Content="Save &amp; Restart Stack" Background="#F59E0B" BorderBrush="#F59E0B" Foreground="#08090C"/>
            </StackPanel>
          </StackPanel>
        </ScrollViewer>
      </TabItem>
    </TabControl>

    <!-- Footer Status -->
    <TextBlock x:Name="FooterStatus" Grid.Row="4" Margin="0,8,0,0" FontSize="11" Foreground="#8E95A5" Text="Ready."/>
  </Grid>
</Window>
"@

$reader = New-Object System.Xml.XmlNodeReader $xaml
$window = [Windows.Markup.XamlReader]::Load($reader)

$StatusBadge = $window.FindName("StatusBadge")
$StatusBadgeText = $window.FindName("StatusBadgeText")
$GlobalUrlBox = $window.FindName("GlobalUrlBox")
$CopyUrlBtn = $window.FindName("CopyUrlBtn")
$OpenUrlBtn = $window.FindName("OpenUrlBtn")
$StartBtn = $window.FindName("StartBtn")
$RestartBtn = $window.FindName("RestartBtn")
$StopBtn = $window.FindName("StopBtn")
$CheckBtn = $window.FindName("CheckBtn")
$HostSettingsBtn = $window.FindName("HostSettingsBtn")
$HistoryBtn = $window.FindName("HistoryBtn")
$MainTabs = $window.FindName("MainTabs")
$OverviewText = $window.FindName("OverviewText")
$DiagnosticsText = $window.FindName("DiagnosticsText")
$LogSelectCombo = $window.FindName("LogSelectCombo")
$RefreshLogBtn = $window.FindName("RefreshLogBtn")
$HistoryLogText = $window.FindName("HistoryLogText")
$HostModeCombo = $window.FindName("HostModeCombo")
$CustomHostUrlBox = $window.FindName("CustomHostUrlBox")
$TunnelTokenBox = $window.FindName("TunnelTokenBox")
$TargetPortBox = $window.FindName("TargetPortBox")
$SaveHostBtn = $window.FindName("SaveHostBtn")
$SaveAndRestartBtn = $window.FindName("SaveAndRestartBtn")
$FooterStatus = $window.FindName("FooterStatus")

function Load-HostSettings {
    if (-not (Test-Path $ConfigFile)) { return }
    try {
        $cfg = Get-Content $ConfigFile -Raw -Encoding UTF8 | ConvertFrom-Json
        $modeTag = if ($cfg.hostMode) { [string]$cfg.hostMode } else { "quick-tunnel" }
        foreach ($item in $HostModeCombo.Items) {
            if ([string]$item.Tag -eq $modeTag) {
                $HostModeCombo.SelectedItem = $item
                break
            }
        }
        $CustomHostUrlBox.Text = if ($cfg.customHostUrl) { [string]$cfg.customHostUrl } else { "" }
        $TunnelTokenBox.Password = if ($cfg.tunnelNameOrToken) { [string]$cfg.tunnelNameOrToken } else { "" }
        $TargetPortBox.Text = if ($cfg.targetPort) { [string]$cfg.targetPort } else { "5173" }
    } catch {}
}

function Save-HostSettings {
    $selected = $HostModeCombo.SelectedItem
    $modeTag = if ($selected -and $selected.Tag) { [string]$selected.Tag } else { "quick-tunnel" }
    $portNum = 5173
    [void][int]::TryParse($TargetPortBox.Text.Trim(), [ref]$portNum)
    if ($portNum -le 0 -or $portNum -gt 65535) { $portNum = 5173 }
    $cfgObj = [ordered]@{
        hostMode = $modeTag
        customHostUrl = $CustomHostUrlBox.Text.Trim().TrimEnd("/")
        tunnelNameOrToken = $TunnelTokenBox.Password.Trim()
        targetPort = $portNum
        updatedAt = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")
    }
    $cfgObj | ConvertTo-Json -Depth 4 | Set-Content -Path $ConfigFile -Encoding UTF8
    $FooterStatus.Text = "Saved Global Host Settings (mode: $modeTag, port: $portNum)."
}

function Refresh-LogView {
    $selected = $LogSelectCombo.SelectedItem
    $name = if ($selected) { [string]$selected.Content } else { "session-history.log" }
    $path = Join-Path $LogDir $name
    if (Test-Path $path) {
        $lines = Get-Content $path -Tail 150 -Encoding UTF8
        $HistoryLogText.Text = if ($lines) { ($lines -join [Environment]::NewLine) } else { "(Log file is empty)" }
    } else {
        $HistoryLogText.Text = "(No log entries recorded yet in $name)"
    }
}

function Refresh-StateView {
    $st = $null
    if (Test-Path $StateFile) {
        try { $st = Get-Content $StateFile -Raw -Encoding UTF8 | ConvertFrom-Json } catch {}
    }

    $statusVal = if ($st -and $st.status) { [string]$st.status } else { "STOPPED" }
    $StatusBadgeText.Text = $statusVal
    if ($statusVal -eq "RUNNING") {
        $StatusBadge.Background = "#064E3B"
        $StatusBadge.BorderBrush = "#10B981"
        $StatusBadgeText.Foreground = "#34D399"
    } elseif ($statusVal -eq "PARTIAL") {
        $StatusBadge.Background = "#451A03"
        $StatusBadge.BorderBrush = "#F59E0B"
        $StatusBadgeText.Foreground = "#FBBF24"
    } else {
        $StatusBadge.Background = "#1F2430"
        $StatusBadge.BorderBrush = "#4B5563"
        $StatusBadgeText.Foreground = "#9CA3AF"
    }

    $gUrl = if ($st -and $st.globalUrl) { [string]$st.globalUrl } else { "" }
    $GlobalUrlBox.Text = if ($gUrl) { $gUrl } elseif ($statusVal -eq "STOPPED") { "Stopped - click Start to launch global tunnel" } else { "Waiting for Cloudflare URL..." }

    $lines = @()
    $lines += "Status      : $statusVal"
    $lines += "Local Web   : http://localhost:5173/"
    $lines += "Global URL  : $(if ($gUrl) { $gUrl } else { '(pending/stopped)' })"
    if ($st -and $st.startedAt) { $lines += "Started At  : $($st.startedAt)" }
    if ($st -and $st.supervisorPid) { $lines += "Supervisor  : PID $($st.supervisorPid)" }
    $lines += ""
    $lines += "Managed Services:"
    if ($st -and $st.services) {
        foreach ($prop in $st.services.PSObject.Properties) {
            $svc = $prop.Value
            $alive = $false
            if ($svc -and $svc.pid) {
                $alive = [bool](Get-Process -Id ([int]$svc.pid) -ErrorAction SilentlyContinue)
            }
            $stateStr = if ($alive) { "ALIVE" } else { "DOWN" }
            $lines += ("  - {0,-10} | PID {1,-7} | {2}" -f $prop.Name, $svc.pid, $stateStr)
        }
    } else {
        $lines += "  (No active child services)"
    }
    $OverviewText.Text = ($lines -join [Environment]::NewLine)

    if (Test-Path $DiagFile) {
        try {
            $d = Get-Content $DiagFile -Raw -Encoding UTF8 | ConvertFrom-Json
            $dLines = @("Last Checked: $($d.checkedAt) (Full Typecheck: $($d.fullTypecheckRan))", "")
            $dLines += "=== LOCAL SERVICES ==="
            foreach ($s in $d.localServices) {
                $dLines += ("  [{0,-4}] {1} -> HTTP {2} ({3}ms)" -f $s.status, $s.name, $s.httpCode, $s.latencyMs)
            }
            $dLines += ""
            $dLines += "=== API KEYS (.env) ==="
            foreach ($k in $d.apiKeys) {
                $dLines += ("  [{0,-11}] {1,-26} {2}" -f $k.status, $k.name, $k.detail)
            }
            $dLines += ""
            $dLines += "=== UPSTREAM APIS ==="
            foreach ($u in $d.upstreamApis) {
                $dLines += ("  [{0,-4}] {1,-18} {2}" -f $u.status, $u.name, $u.detail)
            }
            $dLines += ""
            $dLines += "=== CODE / RUNTIME ERRORS ==="
            if ($d.codeErrors -and $d.codeErrors.Count -gt 0) {
                foreach ($ce in $d.codeErrors) {
                    $dLines += "  [$($ce.source)] $($ce.message)"
                }
            } else {
                $dLines += "  No broken code or runtime errors detected."
            }
            $DiagnosticsText.Text = ($dLines -join [Environment]::NewLine)
        } catch {}
    }
}

$script:BusyProc = $null
function Invoke-BackgroundTask([string]$File, [string]$ArgString, [string]$Label, [bool]$GoDiagTab = $false) {
    if ($script:BusyProc -and -not $script:BusyProc.HasExited) {
        $FooterStatus.Text = "Busy with previous command, please wait..."
        return
    }
    $FooterStatus.Text = $Label
    $psi = New-Object System.Diagnostics.ProcessStartInfo
    $psi.FileName = $File
    $psi.Arguments = $ArgString
    $psi.WorkingDirectory = $RootDir
    $psi.UseShellExecute = $false
    $psi.CreateNoWindow = $true
    $psi.WindowStyle = [System.Diagnostics.ProcessWindowStyle]::Hidden
    $p = New-Object System.Diagnostics.Process
    $p.StartInfo = $psi
    [void]$p.Start()
    $script:BusyProc = $p
    $script:GoDiagOnFinish = $GoDiagTab
}

$StartBtn.Add_Click({
    Invoke-BackgroundTask "powershell.exe" "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$DaemonScript`" -Action Start -RootDir `"$RootDir`"" "Starting VelCine services & Cloudflare tunnel..."
})

$RestartBtn.Add_Click({
    Invoke-BackgroundTask "powershell.exe" "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$DaemonScript`" -Action Restart -RootDir `"$RootDir`"" "Restarting VelCine services & tunnel..."
})

$StopBtn.Add_Click({
    Invoke-BackgroundTask "powershell.exe" "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$DaemonScript`" -Action Stop -RootDir `"$RootDir`"" "Stopping all VelCine services..."
})

$CheckBtn.Add_Click({
    Invoke-BackgroundTask "powershell.exe" "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$DiagScript`" -Full -RootDir `"$RootDir`"" "Running API checks, port health & TypeScript code scan..." $true
})

$HistoryBtn.Add_Click({
    $MainTabs.SelectedIndex = 2
    Refresh-LogView
})

$HostSettingsBtn.Add_Click({
    Load-HostSettings
    $MainTabs.SelectedIndex = 3
})

$SaveHostBtn.Add_Click({ Save-HostSettings })
$SaveAndRestartBtn.Add_Click({
    Save-HostSettings
    Invoke-BackgroundTask "powershell.exe" "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$DaemonScript`" -Action Restart -RootDir `"$RootDir`"" "Restarting VelCine stack with new Global Host settings..."
})

$RefreshLogBtn.Add_Click({ Refresh-LogView })
$LogSelectCombo.Add_SelectionChanged({ Refresh-LogView })

$CopyUrlBtn.Add_Click({
    $u = $GlobalUrlBox.Text.Trim()
    if ($u -match "^https?://") {
        [System.Windows.Forms.Clipboard]::SetText($u)
        $FooterStatus.Text = "Copied URL to clipboard: $u"
    } else {
        $FooterStatus.Text = "No active URL to copy yet."
    }
})

$OpenUrlBtn.Add_Click({
    $u = $GlobalUrlBox.Text.Trim()
    if ($u -match "^https?://") {
        Start-Process $u
        $FooterStatus.Text = "Opened $u in default browser."
    } else {
        Start-Process "http://localhost:5173/"
        $FooterStatus.Text = "Global URL not ready; opened http://localhost:5173/."
    }
})

$timer = New-Object System.Windows.Threading.DispatcherTimer
$timer.Interval = [TimeSpan]::FromSeconds(2)
$timer.Add_Tick({
    if ($script:BusyProc -and $script:BusyProc.HasExited) {
        $script:BusyProc = $null
        $FooterStatus.Text = "Command completed at $(Get-Date -Format 'HH:mm:ss')."
        if ($script:GoDiagOnFinish) {
            $script:GoDiagOnFinish = $false
            $MainTabs.SelectedIndex = 1
        }
        Refresh-LogView
    }
    Refresh-StateView
})
$timer.Start()

Load-HostSettings
Refresh-StateView
Refresh-LogView
$window.ShowDialog() | Out-Null
