# 我的应用启动台（WPF 美观版）。双击桌面「应用启动台」或 应用启动台.bat 打开。
# 自动扫描本文件夹下、带 dev 脚本的应用，点按钮即启动并在浏览器预览。
$ErrorActionPreference = 'Stop'
$logPath = Join-Path $PSScriptRoot '启动台-错误日志.txt'

function Show-FatalError($msg) {
  try { Set-Content -LiteralPath $logPath -Value $msg -Encoding UTF8 } catch {}
  try {
    Add-Type -AssemblyName System.Windows.Forms
    [void][System.Windows.Forms.MessageBox]::Show("启动台出错了：`n`n$msg`n`n详情已写入 启动台-错误日志.txt", "应用启动台")
  } catch {}
}

try {
  Add-Type -AssemblyName PresentationFramework, PresentationCore, WindowsBase

  function B($hex) { (New-Object System.Windows.Media.BrushConverter).ConvertFromString($hex) }
  function TH { param($l, $t, $r, $b) New-Object System.Windows.Thickness($l, $t, $r, $b) }

  $script:cGreenD = B '#0F7D52'
  $script:cSoft   = B '#5A6B73'

  # —— 找 npm ——
  $npm = Get-Command npm.cmd -ErrorAction SilentlyContinue
  if (-not $npm) { $npm = Get-Command npm -ErrorAction SilentlyContinue }
  if (-not $npm) { Show-FatalError "没有找到 npm，请先安装 Node.js（https://nodejs.org，选 LTS 版）。"; return }
  $script:npmPath = $npm.Source

  # —— 发现应用 ——
  $root = $PSScriptRoot
  $script:procs = @{}
  $script:cards = @()
  $apps = @()
  $basePort = 5173
  Get-ChildItem -LiteralPath $root -Directory -ErrorAction SilentlyContinue | Sort-Object Name | ForEach-Object {
    $pkgPath = Join-Path $_.FullName 'package.json'
    if (Test-Path -LiteralPath $pkgPath) {
      try {
        $pkg = Get-Content -LiteralPath $pkgPath -Raw -Encoding UTF8 | ConvertFrom-Json
        if ($pkg.scripts -and ($pkg.scripts.PSObject.Properties.Name -contains 'dev')) {
          $title = if ($pkg.description) { [string]$pkg.description } elseif ($pkg.name) { [string]$pkg.name } else { $_.Name }
          $apps += [pscustomobject]@{ Title = $title; Folder = $_.Name; Path = $_.FullName; Port = $basePort }
          $basePort++
        }
      } catch {}
    }
  }

  function Find-FreePort([int]$start) {
    for ($p = $start; $p -lt ($start + 60); $p++) {
      try { $l = New-Object System.Net.Sockets.TcpListener([System.Net.IPAddress]::Loopback, $p); $l.Start(); $l.Stop(); return $p } catch {}
    }
    return $start
  }

  # —— 界面骨架（XAML）——
  [xml]$xaml = @'
<Window xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation"
        xmlns:x="http://schemas.microsoft.com/winfx/2006/xaml"
        Title="我的应用启动台" Height="600" Width="600" MinWidth="460" MinHeight="380"
        WindowStartupLocation="CenterScreen" Background="#F2F7F5"
        FontFamily="Microsoft YaHei UI, Segoe UI">
  <Window.Resources>
    <Style x:Key="StartBtn" TargetType="Button">
      <Setter Property="Foreground" Value="White"/>
      <Setter Property="FontWeight" Value="Bold"/>
      <Setter Property="FontSize" Value="14"/>
      <Setter Property="Cursor" Value="Hand"/>
      <Setter Property="Height" Value="40"/>
      <Setter Property="Template">
        <Setter.Value>
          <ControlTemplate TargetType="Button">
            <Border x:Name="bd" Background="#16A06B" CornerRadius="10" Padding="18,0">
              <ContentPresenter HorizontalAlignment="Center" VerticalAlignment="Center"/>
            </Border>
            <ControlTemplate.Triggers>
              <Trigger Property="IsMouseOver" Value="True"><Setter TargetName="bd" Property="Background" Value="#0F7D52"/></Trigger>
              <Trigger Property="IsEnabled" Value="False"><Setter TargetName="bd" Property="Background" Value="#A9D9C6"/></Trigger>
            </ControlTemplate.Triggers>
          </ControlTemplate>
        </Setter.Value>
      </Setter>
    </Style>
    <Style x:Key="StopBtn" TargetType="Button">
      <Setter Property="Foreground" Value="#E5534B"/>
      <Setter Property="FontWeight" Value="Bold"/>
      <Setter Property="FontSize" Value="14"/>
      <Setter Property="Cursor" Value="Hand"/>
      <Setter Property="Height" Value="40"/>
      <Setter Property="Template">
        <Setter.Value>
          <ControlTemplate TargetType="Button">
            <Border x:Name="bd" Background="White" BorderBrush="#E4EAEC" BorderThickness="1" CornerRadius="10" Padding="16,0">
              <ContentPresenter HorizontalAlignment="Center" VerticalAlignment="Center"/>
            </Border>
            <ControlTemplate.Triggers>
              <Trigger Property="IsMouseOver" Value="True"><Setter TargetName="bd" Property="Background" Value="#FDECEA"/></Trigger>
            </ControlTemplate.Triggers>
          </ControlTemplate>
        </Setter.Value>
      </Setter>
    </Style>
  </Window.Resources>
  <Grid Margin="22,20,22,20">
    <Grid.RowDefinitions>
      <RowDefinition Height="Auto"/>
      <RowDefinition Height="Auto"/>
      <RowDefinition Height="*"/>
    </Grid.RowDefinitions>
    <TextBlock Grid.Row="0" Text="我的应用启动台" FontSize="22" FontWeight="Bold" Foreground="#0F7D52"/>
    <TextBlock Grid.Row="1" Margin="0,6,0,16" Foreground="#5A6B73" FontSize="13"
               Text="点「启动并预览」就会在浏览器打开，不用再开 PowerShell。看完点「停止」。"/>
    <ScrollViewer Grid.Row="2" VerticalScrollBarVisibility="Auto">
      <StackPanel x:Name="AppList"/>
    </ScrollViewer>
  </Grid>
</Window>
'@

  $reader = New-Object System.Xml.XmlNodeReader $xaml
  $window = [Windows.Markup.XamlReader]::Load($reader)
  $appList = $window.FindName('AppList')
  $startStyle = $window.FindResource('StartBtn')
  $stopStyle = $window.FindResource('StopBtn')

  # —— 按钮事件（用 $script: 变量，确保事件触发时能访问）——
  $onStart = {
    param($s, $e)
    $a = $s.Tag.App; $st = $s.Tag.Status
    $existing = $script:procs[$a.Path]
    if ($existing -and -not $existing.Proc.HasExited) { Start-Process ("http://localhost:{0}/" -f $existing.Port); return }
    $port = Find-FreePort $a.Port
    $p = Start-Process -FilePath $script:npmPath -ArgumentList @('run', 'dev', '--', '--port', "$port", '--host') -WorkingDirectory $a.Path -WindowStyle Hidden -PassThru
    $script:procs[$a.Path] = [pscustomobject]@{ Proc = $p; Port = $port }
    $st.Text = '● 启动中…'; $st.Foreground = $script:cGreenD; $s.IsEnabled = $false
    $t = New-Object System.Windows.Threading.DispatcherTimer
    $t.Interval = [TimeSpan]::FromMilliseconds(3500)
    $t.Tag = @{ Path = $a.Path; StartBtn = $s }
    $t.Add_Tick({
      param($ts, $te)
      $ts.Stop()
      $info = $script:procs[$ts.Tag.Path]
      if ($info) { Start-Process ("http://localhost:{0}/" -f $info.Port) }
      $ts.Tag.StartBtn.IsEnabled = $true
    })
    $t.Start()
  }

  $onStop = {
    param($s, $e)
    $a = $s.Tag.App
    $info = $script:procs[$a.Path]
    if ($info -and -not $info.Proc.HasExited) { Start-Process taskkill -ArgumentList '/PID', "$($info.Proc.Id)", '/T', '/F' -WindowStyle Hidden -Wait }
    $script:procs.Remove($a.Path)
    $s.Tag.Status.Text = '● 已停止'; $s.Tag.Status.Foreground = $script:cSoft; $s.Tag.StartBtn.IsEnabled = $true
  }

  function New-Card($app) {
    $border = New-Object System.Windows.Controls.Border
    $border.Background = [System.Windows.Media.Brushes]::White
    $border.CornerRadius = New-Object System.Windows.CornerRadius 14
    $border.Padding = (TH 16 16 16 16)
    $border.Margin = (TH 0 0 0 12)
    $border.BorderBrush = B '#E8EEEC'
    $border.BorderThickness = (TH 1 1 1 1)
    $sh = New-Object System.Windows.Media.Effects.DropShadowEffect
    $sh.Color = [System.Windows.Media.Colors]::Black; $sh.Opacity = 0.08; $sh.BlurRadius = 16; $sh.ShadowDepth = 2; $sh.Direction = 270
    $border.Effect = $sh

    $grid = New-Object System.Windows.Controls.Grid
    $c0 = New-Object System.Windows.Controls.ColumnDefinition; $c0.Width = 'Auto'
    $c1 = New-Object System.Windows.Controls.ColumnDefinition
    $c0.Width = [System.Windows.GridLength]::new(1, 'Star')
    $c1.Width = [System.Windows.GridLength]::Auto
    $grid.ColumnDefinitions.Add($c0); $grid.ColumnDefinitions.Add($c1)

    $left = New-Object System.Windows.Controls.StackPanel
    $left.VerticalAlignment = 'Center'; $left.Margin = (TH 0 0 12 0)
    $nameT = New-Object System.Windows.Controls.TextBlock
    $nameT.Text = $app.Title; $nameT.FontWeight = [System.Windows.FontWeights]::Bold; $nameT.FontSize = 15
    $nameT.Foreground = B '#1F2A30'; $nameT.TextWrapping = 'Wrap'
    $subT = New-Object System.Windows.Controls.TextBlock
    $subT.Text = ('{0}  ·  端口 {1}' -f $app.Folder, $app.Port); $subT.FontSize = 12; $subT.Margin = (TH 0 4 0 0); $subT.Foreground = $script:cSoft
    $statusT = New-Object System.Windows.Controls.TextBlock
    $statusT.Text = '● 已停止'; $statusT.FontSize = 12; $statusT.Margin = (TH 0 6 0 0); $statusT.Foreground = $script:cSoft
    [void]$left.Children.Add($nameT); [void]$left.Children.Add($subT); [void]$left.Children.Add($statusT)
    [System.Windows.Controls.Grid]::SetColumn($left, 0)

    $right = New-Object System.Windows.Controls.StackPanel
    $right.Orientation = 'Horizontal'; $right.VerticalAlignment = 'Center'
    $startB = New-Object System.Windows.Controls.Button
    $startB.Content = '启动并预览'; $startB.Style = $startStyle; $startB.Width = 120
    $startB.Tag = @{ App = $app; Status = $statusT }
    $startB.Add_Click($onStart)
    $stopB = New-Object System.Windows.Controls.Button
    $stopB.Content = '停止'; $stopB.Style = $stopStyle; $stopB.Width = 80; $stopB.Margin = (TH 10 0 0 0)
    $stopB.Tag = @{ App = $app; Status = $statusT; StartBtn = $startB }
    $stopB.Add_Click($onStop)
    [void]$right.Children.Add($startB); [void]$right.Children.Add($stopB)
    [System.Windows.Controls.Grid]::SetColumn($right, 1)

    [void]$grid.Children.Add($left); [void]$grid.Children.Add($right)
    $border.Child = $grid
    return [pscustomobject]@{ Border = $border; Status = $statusT; StartBtn = $startB; App = $app }
  }

  if ($apps.Count -eq 0) {
    $empty = New-Object System.Windows.Controls.TextBlock
    $empty.Text = '没有发现可启动的应用。请把启动台放在包含各应用文件夹的目录里（应用里要有 package.json）。'
    $empty.Foreground = $script:cSoft; $empty.TextWrapping = 'Wrap'
    [void]$appList.Children.Add($empty)
  } else {
    foreach ($app in $apps) {
      $card = New-Card $app
      [void]$appList.Children.Add($card.Border)
      $script:cards += $card
    }
  }

  # —— 状态刷新 ——
  $refresh = New-Object System.Windows.Threading.DispatcherTimer
  $refresh.Interval = [TimeSpan]::FromMilliseconds(1500)
  $refresh.Add_Tick({
    foreach ($c in $script:cards) {
      $info = $script:procs[$c.App.Path]
      if ($info -and -not $info.Proc.HasExited) {
        if ($c.Status.Text -ne '● 启动中…') { $c.Status.Text = ('● 运行中 · localhost:{0}' -f $info.Port); $c.Status.Foreground = $script:cGreenD }
      } else {
        $c.Status.Text = '● 已停止'; $c.Status.Foreground = $script:cSoft; $c.StartBtn.IsEnabled = $true
      }
    }
  })
  $refresh.Start()

  $window.Add_Closing({
    foreach ($k in @($script:procs.Keys)) {
      $info = $script:procs[$k]
      if ($info -and -not $info.Proc.HasExited) { try { Start-Process taskkill -ArgumentList '/PID', "$($info.Proc.Id)", '/T', '/F' -WindowStyle Hidden -Wait } catch {} }
    }
  })

  [void]$window.ShowDialog()
} catch {
  Show-FatalError ($_.Exception.ToString() + "`n`n" + $_.ScriptStackTrace)
}
