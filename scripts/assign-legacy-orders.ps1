param(
    [Parameter(Mandatory=$true)][string]$OwnerEmail,
    [Parameter(Mandatory=$true)][string]$IdsFile,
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
$env:NAAPIT_MAP_EMAIL=$OwnerEmail
$env:NAAPIT_MAP_IDS_FILE=(Resolve-Path -LiteralPath $IdsFile).Path
if (!(Test-Path Env:NAAPIT_DB_PASSWORD)) {
    $env:NAAPIT_DB_PASSWORD=[System.Net.NetworkCredential]::new('',(Read-Host 'MySQL password' -AsSecureString)).Password
}
Push-Location (Join-Path $projectRoot 'backend')
try {
    & $Maven spring-boot:run '-Dspring-boot.run.arguments=--spring.main.web-application-type=none'
    if ($LASTEXITCODE -ne 0) { throw 'Mapping failed. The mapping transaction was rolled back.' }
} finally {
    Pop-Location
    Remove-Item Env:NAAPIT_MAP_EMAIL,Env:NAAPIT_MAP_IDS_FILE -ErrorAction SilentlyContinue
}

