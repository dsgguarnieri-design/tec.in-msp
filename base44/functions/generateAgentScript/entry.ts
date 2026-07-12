import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';

Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') {
      return Response.json({ success: false, error: 'Method not allowed' }, { status: 200 });
    }

    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);

    if (!user) {
      return Response.json({ success: false, error: 'Não autorizado' }, { status: 200 });
    }
    if (user.role !== 'admin') {
      return Response.json({ success: false, error: 'Acesso restrito a administradores' }, { status: 200 });
    }

    const { client_id } = await req.json();
    if (!client_id) {
      return Response.json({ success: false, error: 'client_id é obrigatório' }, { status: 200 });
    }

    // Buscar dados do cliente para embeddar no script
    const client = await base44.entities.Client.get(client_id).catch(() => null);
    const clientName = client?.name || 'Cliente';
    const clientCompany = client?.company || clientName;

    const script = buildPowerShellScript(client_id, clientName, clientCompany);

    return Response.json({ success: true, script });
  } catch (error) {
    return Response.json({ success: false, error: error.message }, { status: 200 });
  }
});

function buildPowerShellScript(clientId, clientName, clientCompany) {
  return `# ============================================================
# TEC.IN MSP - Agente de Inventario de Ativos
# Empresa: ${clientName} (${clientCompany})
# Client ID: ${clientId}
# ============================================================
# Este script coleta informacoes de hardware e software do equipamento
# e salva um arquivo JSON na area de trabalho para envio a TEC.IN MSP.
# Execute como Administrador para obter todas as informacoes.
# ============================================================

$ErrorActionPreference = "SilentlyContinue"

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host " TEC.IN MSP - Agente de Inventario" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host " Empresa: ${clientName}" -ForegroundColor White
Write-Host ""

# --- Hostname ---
$hostname = $env:COMPUTERNAME

# --- Sistema Operacional ---
$osInfo = Get-CimInstance Win32_OperatingSystem
$operatingSystem = ($osInfo.Caption + " " + $osInfo.Version).Trim()

# --- Tipo de Ativo ---
$osCaption = $osInfo.Caption
$isServer = $osCaption -match "Server"
$battery = Get-CimInstance Win32_Battery
$isNotebook = $null -ne $battery
if ($isServer) {
    $assetType = "Servidor"
} elseif ($isNotebook) {
    $assetType = "Notebook"
} else {
    $assetType = "Workstation"
}

# --- IP Local ---
$networkAdapters = Get-NetIPConfiguration | Where-Object { $_.IPv4DefaultGateway -ne $null -and $_.NetAdapter.Status -eq "Up" }
$ipLocal = ($networkAdapters | Select-Object -First 1).IPv4Address.IPAddress
if (-not $ipLocal) {
    $ipLocal = (Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.PrefixOrigin -eq "Dhcp" -or $_.PrefixOrigin -eq "Manual" } | Select-Object -First 1).IPAddress
}

# --- Fabricante e Modelo ---
$cs = Get-CimInstance Win32_ComputerSystem
$manufacturer = $cs.Manufacturer
$model = $cs.Model

# --- Numero de Serie ---
$bios = Get-CimInstance Win32_BIOS
$serialNumber = $bios.SerialNumber

# --- Processador ---
$cpuInfo = Get-CimInstance Win32_Processor
$cpu = ($cpuInfo | Select-Object -First 1).Name

# --- Memoria RAM ---
$totalRAM = [math]::Round($cs.TotalPhysicalMemory / 1GB, 0)
$ram = "$totalRAM GB"

# --- Armazenamento ---
$disks = Get-CimInstance Win32_DiskDrive
$diskSizes = $disks | ForEach-Object { [math]::Round($_.Size / 1GB, 0).ToString() + "GB" }
$disk = ($diskSizes -join " + ")

# --- Montar objeto ---
$asset = [PSCustomObject]@{
    client_id         = "${clientId}"
    hostname          = $hostname
    asset_type        = $assetType
    operating_system  = $operatingSystem
    ip_local          = $ipLocal
    manufacturer      = $manufacturer
    model             = $model
    serial_number     = $serialNumber
    cpu               = $cpu
    ram               = $ram
    disk              = $disk
    collected_at      = (Get-Date).ToString("yyyy-MM-ddTHH:mm:ssZ")
    agent_version     = "1.0.0"
}

# --- Salvar arquivo JSON na area de trabalho ---
$desktopPath = [Environment]::GetFolderPath("Desktop")
$fileName = "inventario-$hostname-$(Get-Date -Format 'yyyyMMdd').json"
$filePath = Join-Path $desktopPath $fileName

$asset | ConvertTo-Json -Depth 3 | Out-File -FilePath $filePath -Encoding UTF8

Write-Host " Coleta concluida com sucesso!" -ForegroundColor Green
Write-Host ""
Write-Host " Resumo do inventario:" -ForegroundColor Yellow
Write-Host "   Hostname:       $hostname" -ForegroundColor White
Write-Host "   Tipo:           $assetType" -ForegroundColor White
Write-Host "   Sistema:        $operatingSystem" -ForegroundColor White
Write-Host "   IP Local:       $ipLocal" -ForegroundColor White
Write-Host "   Fabricante:     $manufacturer" -ForegroundColor White
Write-Host "   Modelo:         $model" -ForegroundColor White
Write-Host "   Serial:         $serialNumber" -ForegroundColor White
Write-Host "   Processador:    $cpu" -ForegroundColor White
Write-Host "   RAM:            $ram" -ForegroundColor White
Write-Host "   Disco(s):       $disk" -ForegroundColor White
Write-Host ""
Write-Host " Arquivo salvo em:" -ForegroundColor Yellow
Write-Host "   $filePath" -ForegroundColor White
Write-Host ""
Write-Host " Envie este arquivo para suporte@tecinmsp.com.br" -ForegroundColor Cyan
Write-Host " ou pelo painel do cliente da TEC.IN MSP." -ForegroundColor Cyan
Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# Copiar caminho para a area de transferencia
$filePath | Set-Clipboard
Write-Host " Caminho do arquivo copiado para a area de transferencia." -ForegroundColor Green
Write-Host ""
`;
}