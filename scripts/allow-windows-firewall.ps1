#Requires -Version 5.1
#Requires -RunAsAdministrator
[CmdletBinding()]
param(
    [ValidateRange(1, 65535)]
    [int]$Port = 8787,
    [string]$NodePath
)

$ErrorActionPreference = "Stop"
$RuleName = "PocketBeam TCP $Port (Private LAN)"

if (-not $NodePath) {
    $Listener = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($Listener) {
        $ProcessInfo = Get-CimInstance -ClassName Win32_Process -Filter "ProcessId = $($Listener.OwningProcess)"
        if ($ProcessInfo.CommandLine -notmatch "server\.js") {
            throw "The process listening on port $Port does not look like PocketBeam. Start PocketBeam first, or pass -NodePath explicitly."
        }
        $NodePath = $ProcessInfo.ExecutablePath
    }
}

if (-not $NodePath) {
    $NodeCommand = Get-Command node.exe -ErrorAction SilentlyContinue
    if ($NodeCommand) { $NodePath = $NodeCommand.Source }
}

if (-not $NodePath -or -not (Test-Path -LiteralPath $NodePath -PathType Leaf)) {
    throw "Could not locate node.exe. Start PocketBeam first, then run this helper again, or pass -NodePath with the full path to node.exe."
}

Get-NetFirewallRule -DisplayName $RuleName -ErrorAction SilentlyContinue | Remove-NetFirewallRule
New-NetFirewallRule -DisplayName $RuleName -Description "Allow PocketBeam local transfers on trusted Private networks only." -Direction Inbound -Action Allow -Enabled True -Profile Private -Protocol TCP -LocalPort $Port -Program $NodePath | Out-Null

Write-Host "Created firewall rule: $RuleName" -ForegroundColor Green
Write-Host "Program: $NodePath"
Write-Host "Scope: Private network profile only, TCP port $Port."
