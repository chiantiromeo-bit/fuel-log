# One-command setup for Fuel Log (Windows PowerShell).
#   Run from this folder:  powershell -ExecutionPolicy Bypass -File .\setup.ps1
# It installs the libraries, downloads the official food databases (~1.6 GB, almost all Open Food Facts),
# builds the app's food database, runs the accuracy tests and builds the app.
# Re-running is safe: finished downloads are skipped.
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

function Step($text) { Write-Host "`n==> $text" -ForegroundColor Cyan }
function Run($what) {
  & cmd /c $what
  if ($LASTEXITCODE -ne 0) { throw "Step failed: $what (exit code $LASTEXITCODE). See README > Troubleshooting." }
}

Step 'Checking Node.js'
$node = Get-Command node -ErrorAction SilentlyContinue
if (-not $node) { throw 'Node.js is not installed. Install the LTS version (24 or newer) from https://nodejs.org, then open a NEW PowerShell window and run this again.' }
$major = [int]((node --version).TrimStart('v').Split('.')[0])
if ($major -lt 24) { throw "Node.js $(node --version) is too old. Install version 24 or newer from https://nodejs.org." }
Write-Host "Node.js $(node --version) OK"

Step 'Installing libraries (npm install)'
Run 'npm install'

Step 'Downloading official food databases (first time: 10-40 min depending on your internet)'
Run 'npm run download'

Step 'Building the food database (about 2 min)'
Run 'npm run build-db'

Step 'Running accuracy tests (app values vs official values)'
Run 'npm test'

Step 'Building the app'
Run 'npm run build'

Write-Host "`nAll done." -ForegroundColor Green
Write-Host 'Try it on this computer:   npm run preview    then open the http://localhost:4173 link it prints.'
Write-Host 'Put it on your phone:      see README.md, "Put it online" (GitHub Pages, free).'
