param(
    [Parameter(Mandatory = $true)][string]$CertificateThumbprint,
    [string]$TimestampUrl = "http://timestamp.digicert.com",
    [string]$InputDirectory = ""
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
if ([string]::IsNullOrWhiteSpace($InputDirectory)) {
    $InputDirectory = Get-ChildItem -LiteralPath (Join-Path $root "dist-unsigned") -Directory |
        Sort-Object LastWriteTime -Descending |
        Select-Object -First 1 -ExpandProperty FullName
}
if ([string]::IsNullOrWhiteSpace($InputDirectory)) { throw "Nenhum build foi encontrado em dist-unsigned." }
$signTool = Get-ChildItem -LiteralPath "C:\Program Files (x86)\Windows Kits\10\bin" -Filter "signtool.exe" -Recurse -ErrorAction SilentlyContinue |
    Where-Object { $_.FullName -match "\\x64\\signtool\.exe$" } |
    Sort-Object FullName -Descending |
    Select-Object -First 1
if (-not $signTool) { throw "signtool.exe nao encontrado. Instale o Windows SDK." }

$files = @("SentixUpdater.exe", "SentixAgentSetup.exe")
foreach ($name in $files) {
    $path = Join-Path $InputDirectory $name
    if (-not (Test-Path -LiteralPath $path)) { throw "Arquivo nao encontrado: $path" }
    & $signTool.FullName sign /sha1 $CertificateThumbprint /fd SHA256 /tr $TimestampUrl /td SHA256 $path
    if ($LASTEXITCODE -ne 0) { throw "Falha ao assinar $name" }
    & $signTool.FullName verify /pa /v $path
    if ($LASTEXITCODE -ne 0) { throw "Falha ao verificar a assinatura de $name" }
}
Write-Host "Binarios assinados e verificados."
