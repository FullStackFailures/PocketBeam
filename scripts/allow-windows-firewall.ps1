#Requires -Version 5.1
#Requires -RunAsAdministrator
[CmdletBinding()]
param(
    [ValidateRange(1, 65535)]
    [int]$Port = 8787,
    [string]$NodePath
)

$ErrorActionPreference = "Stop"
$RuleName = "PocketBeam TCP $Port (Local subnet)"
$LegacyRuleName = "PocketBeam TCP $Port (Private LAN)"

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

# Remove the earlier Private-profile-only rule and replace it with a rule
# that also works when Windows classifies a home/hotspot network as Public.
# RemoteAddress LocalSubnet prevents this from becoming an internet-wide rule.
Get-NetFirewallRule -DisplayName $LegacyRuleName -ErrorAction SilentlyContinue | Remove-NetFirewallRule
Get-NetFirewallRule -DisplayName $RuleName -ErrorAction SilentlyContinue | Remove-NetFirewallRule
New-NetFirewallRule -DisplayName $RuleName -Description "Allow PocketBeam only from directly connected local subnets." -Direction Inbound -Action Allow -Enabled True -Profile Any -Protocol TCP -LocalPort $Port -Program $NodePath -RemoteAddress LocalSubnet | Out-Null

Write-Host "Created firewall rule: $RuleName" -ForegroundColor Green
Write-Host "Program: $NodePath"
Write-Host "Scope: LocalSubnet only; applies to all Windows network profiles."
