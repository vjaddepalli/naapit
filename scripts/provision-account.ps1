param(
    [Parameter(Mandatory=$true)][string]$Email,
    [ValidateSet('OWNER','ADMIN')][string]$Role='OWNER',
    [string]$Maven=''
)
$ErrorActionPreference='Stop'
$projectRoot=Split-Path $PSScriptRoot -Parent
if (!$Maven) {
    $command=Get-Command mvn.cmd -ErrorAction SilentlyContinue
    if ($command) { $Maven=$command.Source }
    else { $Maven='C:\Program Files\JetBrains\IntelliJ IDEA 2025.3.4\plugins\maven\lib\maven3\bin\mvn.cmd' }
}
if (!(Test-Path -LiteralPath $Maven)) { throw 'Maven not found. Pass -Maven with the full mvn.cmd path.' }
if (!(Test-Path Env:NAAPIT_DB_PASSWORD)) {
    $env:NAAPIT_DB_PASSWORD=[System.Net.NetworkCredential]::new('',(Read-Host 'MySQL password' -AsSecureString)).Password
}
$env:NAAPIT_PROVISION_EMAIL=$Email
$env:NAAPIT_PROVISION_ROLE=$Role
$env:NAAPIT_PROVISION_PASSWORD=[System.Net.NetworkCredential]::new('',(Read-Host 'New account password (12+ characters, max 72 UTF-8 bytes)' -AsSecureString)).Password
Push-Location (Join-Path $projectRoot 'backend')
try {
    & $Maven spring-boot:run '-Dspring-boot.run.arguments=--spring.main.web-application-type=none'
    if ($LASTEXITCODE -ne 0) { throw 'Provisioning failed. Check the error above. No password was printed.' }
} finally {
    Pop-Location
    Remove-Item Env:NAAPIT_PROVISION_EMAIL,Env:NAAPIT_PROVISION_ROLE,Env:NAAPIT_PROVISION_PASSWORD -ErrorAction SilentlyContinue
}

