# Showcase Hub - OneDrive backup
# Creates a dated zip of the repository (including .git history) in OneDrive.
# Usage:
#   powershell -ExecutionPolicy Bypass -File tools\backup-to-onedrive.ps1

$ErrorActionPreference = "Stop"

$Source  = "C:\beelink-local-dev-projects\showcase-hub"
$DestDir = "C:\Users\toddw\OneDrive\Dev_Projects\beelink-dev-proj-backups"

New-Item -ItemType Directory -Force -Path $DestDir | Out-Null

$date  = Get-Date -Format "yyyy-MM-dd_HH-mm"
$stamp = git -C $Source rev-parse --short HEAD 2>$null
$suffix = if ($LASTEXITCODE -eq 0 -and $stamp) { "_$stamp" } else { "" }
$dest  = Join-Path $DestDir "showcase-hub-$date$suffix.zip"

if (Test-Path $dest) {
    Write-Host "Backup already exists for this minute: $dest"
    exit 0
}

$items = Get-ChildItem -Force $Source
Compress-Archive -Path $items -DestinationPath $dest -Force

$size = "{0:N1}" -f ((Get-Item $dest).Length / 1MB)
Write-Host "Backup created: $dest ($size MB)"
