param(
    [Parameter(Mandatory = $true)][string]$AgentDirectory,
    [Parameter(Mandatory = $true)][string]$Version,
    [Parameter(Mandatory = $true)][string]$CertificateThumbprint,
    [string]$EntryPoint = "SentixAgent.exe",
    [string]$ServiceName = "SentixAgent",
    [string]$OutputDirectory = ""
)

$ErrorActionPreference = "Stop"

if ($Version -notmatch '^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$') {
    throw "Versao invalida. Use SemVer, por exemplo 5.0.0 ou 5.0.0-rc.1."
}

$source = (Resolve-Path -LiteralPath $AgentDirectory).Path
if (-not (Test-Path -LiteralPath $source -PathType Container)) {
    throw "Diretorio do agente nao encontrado: $AgentDirectory"
}

$entryPointPath = Join-Path $source $EntryPoint
if (-not (Test-Path -LiteralPath $entryPointPath -PathType Leaf)) {
    throw "Executavel principal nao encontrado: $entryPointPath"
}

$expectedThumbprint = ($CertificateThumbprint -replace '\s', '').ToUpperInvariant()
if ($expectedThumbprint -notmatch '^[A-F0-9]{40,64}$') {
    throw "Thumbprint de certificado invalido."
}

$portableExecutables = Get-ChildItem -LiteralPath $source -Recurse -File |
    Where-Object { $_.Extension -in @('.exe', '.dll') }
if (-not $portableExecutables) {
    throw "Nenhum executavel ou biblioteca foi encontrado no pacote."
}

foreach ($binary in $portableExecutables) {
    $signature = Get-AuthenticodeSignature -LiteralPath $binary.FullName
    if ($signature.Status -ne 'Valid' -or -not $signature.SignerCertificate) {
        throw "Assinatura Authenticode invalida em $($binary.FullName): $($signature.Status)"
    }
    $actualThumbprint = ($signature.SignerCertificate.Thumbprint -replace '\s', '').ToUpperInvariant()
    if ($actualThumbprint -ne $expectedThumbprint) {
        throw "Certificado inesperado em $($binary.FullName). Esperado: $expectedThumbprint; encontrado: $actualThumbprint"
    }
}

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
if ([string]::IsNullOrWhiteSpace($OutputDirectory)) {
    $OutputDirectory = Join-Path $root 'dist-releases'
}
$output = [System.IO.Path]::GetFullPath($OutputDirectory)
[System.IO.Directory]::CreateDirectory($output) | Out-Null

$safeVersion = $Version -replace '[^0-9A-Za-z.-]', '-'
$zipName = "sentix-agent-$safeVersion.zip"
$zipPath = Join-Path $output $zipName
if (Test-Path -LiteralPath $zipPath) {
    throw "O artefato ja existe e e imutavel: $zipPath"
}

Add-Type -AssemblyName System.IO.Compression.FileSystem
[System.IO.Compression.ZipFile]::CreateFromDirectory(
    $source,
    $zipPath,
    [System.IO.Compression.CompressionLevel]::Optimal,
    $false
)

$hash = (Get-FileHash -LiteralPath $zipPath -Algorithm SHA256).Hash.ToLowerInvariant()
$fileInfo = Get-Item -LiteralPath $zipPath
$metadata = [ordered]@{
    version = $Version
    artifact_filename = $zipName
    sha256 = $hash
    file_size = $fileInfo.Length
    entry_point = $EntryPoint
    service_name = $ServiceName
    expected_signer_thumbprint = $expectedThumbprint
    created_at = [DateTime]::UtcNow.ToString('o')
}
$metadataPath = Join-Path $output "sentix-agent-$safeVersion.release.json"
$metadata | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath $metadataPath -Encoding UTF8

Write-Host "Release validado e empacotado:"
Write-Host "  ZIP: $zipPath"
Write-Host "  Metadados: $metadataPath"
Write-Host "  SHA-256: $hash"
Write-Host "  Tamanho: $($fileInfo.Length) bytes"
