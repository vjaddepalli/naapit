param(
    [Parameter(Mandatory=$true)][string]$Email,
    [ValidateSet('OWNER','ADMIN')][string]$Role='OWNER'
)
$ErrorActionPreference='Stop'
$projectRoot=Split-Path $PSScriptRoot -Parent
$python=Join-Path $projectRoot 'backend\.venv\Scripts\python.exe'
if (!(Test-Path -LiteralPath $python)) {
    $pythonCommand=Get-Command python -ErrorAction SilentlyContinue
    if (!$pythonCommand) { throw 'Python not found. Install Python 3.11 or newer and add it to PATH.' }
    $python=$pythonCommand.Source
}
Write-Host "Using Python: $python"
if (!(Test-Path Env:NAAPIT_DB_PASSWORD)) {
    $env:NAAPIT_DB_PASSWORD=[System.Net.NetworkCredential]::new('',(Read-Host 'PostgreSQL password' -AsSecureString)).Password
}
$env:NAAPIT_PROVISION_EMAIL=$Email
$env:NAAPIT_PROVISION_ROLE=$Role
$env:NAAPIT_PROVISION_PASSWORD=[System.Net.NetworkCredential]::new('',(Read-Host 'New account password (non-empty, max 72 UTF-8 bytes)' -AsSecureString)).Password
Push-Location (Join-Path $projectRoot 'backend')
try {
    & $python -m app.cli provision
    if ($LASTEXITCODE -ne 0) { throw 'Provisioning failed. Check the error above. No password was printed.' }
} finally {
    Pop-Location
    Remove-Item Env:NAAPIT_PROVISION_EMAIL,Env:NAAPIT_PROVISION_ROLE,Env:NAAPIT_PROVISION_PASSWORD -ErrorAction SilentlyContinue
}
