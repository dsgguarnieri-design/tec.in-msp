param(
    [string]$Configuration = "Release"
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$framework = "C:\Windows\Microsoft.NET\Framework64\v4.0.30319"
$csc = Join-Path $framework "csc.exe"
if (-not (Test-Path -LiteralPath $csc)) { throw "Compilador C# do .NET Framework nao encontrado." }

$buildId = "build-" + (Get-Date -Format "yyyyMMdd-HHmmss") + "-" + ([Guid]::NewGuid().ToString("N").Substring(0, 8))
$dist = Join-Path $root ("dist-unsigned\" + $buildId)
New-Item -ItemType Directory -Path $dist -Force | Out-Null
$updaterOut = Join-Path $dist "SentixUpdater.exe"
$setupOut = Join-Path $dist "SentixAgentSetup.exe"
$updaterSources = Get-ChildItem -LiteralPath (Join-Path $root "src\Sentix.Updater") -Filter "*.cs" | ForEach-Object { $_.FullName }
$commonReferences = @(
    "/reference:$framework\System.ServiceProcess.dll",
    "/reference:$framework\System.Net.Http.dll",
    "/reference:$framework\System.Web.Extensions.dll",
    "/reference:$framework\System.IO.Compression.dll",
    "/reference:$framework\System.IO.Compression.FileSystem.dll",
    "/reference:$framework\System.Security.dll"
)

& $csc /nologo /target:exe /optimize+ /platform:anycpu "/out:$updaterOut" $commonReferences $updaterSources
if ($LASTEXITCODE -ne 0) { throw "Falha ao compilar SentixUpdater.exe" }

$bootstrapSource = Join-Path $root "src\Sentix.Bootstrap\Program.cs"
& $csc /nologo /target:exe /optimize+ /platform:anycpu "/out:$setupOut" "/reference:$framework\System.Web.Extensions.dll" "/reference:$framework\System.Security.dll" $bootstrapSource
if ($LASTEXITCODE -ne 0) { throw "Falha ao compilar SentixAgentSetup.exe" }

function Get-StableFileHash([string]$Path) {
    $lastError = $null
    for ($attempt = 0; $attempt -lt 30; $attempt++) {
        try { return (Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash.ToLowerInvariant() }
        catch { $lastError = $_; Start-Sleep -Milliseconds 500 }
    }
    throw "Nao foi possivel ler $Path depois da compilacao: $lastError"
}

$manifest = @{
    generated_at = (Get-Date).ToUniversalTime().ToString("o")
    signed = $false
    warning = "NAO DISTRIBUIR: binarios ainda nao assinados com o certificado TEC.IN MSP"
    files = @(
        @{ name = "SentixUpdater.exe"; sha256 = (Get-StableFileHash $updaterOut); size = (Get-Item -LiteralPath $updaterOut).Length },
        @{ name = "SentixAgentSetup.exe"; sha256 = (Get-StableFileHash $setupOut); size = (Get-Item -LiteralPath $setupOut).Length }
    )
}
$manifest | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath (Join-Path $dist "build-manifest.json") -Encoding UTF8
"NAO DISTRIBUIR ESTES BINARIOS SEM ASSINATURA AUTHENTICODE." | Set-Content -LiteralPath (Join-Path $dist "NAO-DISTRIBUIR-SEM-ASSINAR.txt") -Encoding UTF8
Write-Host "Build concluido em $dist"
