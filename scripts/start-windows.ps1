$ErrorActionPreference = "Stop"

$ProjectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $ProjectRoot

function Get-NodeMajorVersion([string]$NodePath) {
    try {
        $version = (& $NodePath --version 2>$null).Trim()
        if ($version -match '^v?(\d+)\.') { return [int]$Matches[1] }
    } catch { }
    return 0
}

$NodeCommand = Get-Command node -ErrorAction SilentlyContinue
$NodePath = if ($NodeCommand) { $NodeCommand.Source } else { $null }
if (-not $NodePath -or (Get-NodeMajorVersion $NodePath) -lt 20) {
    Write-Host "PocketBeam needs Node.js 20 or newer. Downloading the current Node.js LTS runtime for this user..." -ForegroundColor Cyan
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

    $Architecture = [System.Runtime.InteropServices.RuntimeInformation]::OSArchitecture.ToString()
    switch ($Architecture) {
        "X64"   { $NodeArch = "x64" }
        "Arm64" { $NodeArch = "arm64" }
        default { throw "Unsupported Windows architecture: $Architecture. Install Node.js 20+ manually and try again." }
    }

    $ReleaseIndex = Invoke-RestMethod -Uri "https://nodejs.org/dist/index.json" -TimeoutSec 30
    $Release = $ReleaseIndex | Where-Object { $null -ne $_.lts -and $_.lts -ne $false } | Select-Object -First 1
    if (-not $Release) { throw "Could not find an active Node.js LTS release." }

    $RuntimeRoot = Join-Path $env:LOCALAPPDATA "PocketBeam\runtime"
    $RuntimeFolder = Join-Path $RuntimeRoot ("node-" + $Release.version + "-win-" + $NodeArch)
    $NodePath = Join-Path $RuntimeFolder "node.exe"
    if (-not (Test-Path $NodePath)) {
        New-Item -ItemType Directory -Force -Path $RuntimeRoot | Out-Null
        $ArchiveName = "node-" + $Release.version + "-win-" + $NodeArch + ".zip"
        $ArchivePath = Join-Path $RuntimeRoot $ArchiveName
        $DownloadUrl = "https://nodejs.org/dist/" + $Release.version + "/" + $ArchiveName
        Invoke-WebRequest -Uri $DownloadUrl -OutFile $ArchivePath -UseBasicParsing -TimeoutSec 180
        Expand-Archive -LiteralPath $ArchivePath -DestinationPath $RuntimeRoot -Force
        Remove-Item -LiteralPath $ArchivePath -Force
    }
    if (-not (Test-Path $NodePath)) { throw "Node.js runtime download completed, but node.exe was not found." }
}

Write-Host ""
Write-Host "Starting PocketBeam..." -ForegroundColor Green
Write-Host "Your files are stored in your Windows user profile, not inside the downloaded project folder."
Write-Host "Keep this window open while you transfer files. Press Ctrl+C to stop PocketBeam."
Write-Host ""
$env:POCKETBEAM_AUTO_OPEN = "1"
& $NodePath (Join-Path $ProjectRoot "server.js")
exit $LASTEXITCODE
