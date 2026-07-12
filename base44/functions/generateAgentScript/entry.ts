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

    const client = await base44.entities.Client.get(client_id).catch(() => null);
    const clientName = client?.name || 'Cliente';
    const clientCompany = client?.company || clientName;

    const apiUrl = 'https://app.base44.com/api/agents/6a4d89288dd55d4cb8d5d419/functions/registerAssetFromAgent';

    const script = buildBatInstaller(client_id, clientName, clientCompany, apiUrl);

    return Response.json({ success: true, script });
  } catch (error) {
    return Response.json({ success: false, error: error.message }, { status: 200 });
  }
});

function buildBatInstaller(clientId, clientName, clientCompany, apiUrl) {
  // .bat header: extracts embedded PS1 to temp (no Mark-of-the-Web), unblocks, runs with bypass
  const batHeader = [
    '@echo off',
    'chcp 65001 >nul',
    ':: ============================================================',
    ':: TEC.IN MSP - Agente de Inventario (Instalador .BAT)',
    ':: Empresa: ' + clientName + ' (' + clientCompany + ')',
    ':: ============================================================',
    ':: Este arquivo .bat extrai e executa o agente PowerShell embutido.',
    ':: Remove o bloqueio do Windows (Mark of the Web) automaticamente.',
    '::',
    ':: Se o Windows exibir "O Windows protegeu o seu PC":',
    '::   1. Clique em "Mais informacoes"',
    '::   2. Clique em "Executar mesmo assim"',
    ':: ============================================================',
    '',
    'powershell -ExecutionPolicy Bypass -NoProfile -Command "$f=$env:TEMP+\'\\\\tecin_agent.ps1\'; $c=Get-Content -Raw \'%~f0\'; $m=$c -split \'___PS1START___\'; if($m.Length -gt 1){ Set-Content -Path $f -Value $m[1] -Encoding UTF8; Unblock-File -LiteralPath $f -ErrorAction SilentlyContinue; & $f; Remove-Item $f -Force -ErrorAction SilentlyContinue }"',
    'pause',
    'exit /b',
    '___PS1START___',
    '',
  ].join('\n');

  // PowerShell script (same as before, runs from temp file so no MOTW block)
  const ps1Lines = [
    '# ============================================================',
    '# TEC.IN MSP - Agente de Inventario',
    '# Empresa: ' + clientName + ' (' + clientCompany + ')',
    '# Client ID: ' + clientId,
    '# ============================================================',
    '',
    '# --- Auto-elevacao para Administrador ---',
    'if (-not ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {',
    '    Write-Host "Solicitando privilegios de administrador..." -ForegroundColor Yellow',
    '    Start-Process powershell.exe "-ExecutionPolicy Bypass -File $PSCommandPath" -Verb RunAs',
    '    exit',
    '}',
    '',
    '$ErrorActionPreference = "SilentlyContinue"',
    '',
    'Write-Host ""',
    'Write-Host "========================================" -ForegroundColor Cyan',
    'Write-Host " TEC.IN MSP - Agente de Inventario" -ForegroundColor Cyan',
    'Write-Host "========================================" -ForegroundColor Cyan',
    'Write-Host " Empresa: ' + clientName + '" -ForegroundColor White',
    'Write-Host ""',
    '',
    '# ============================================================',
    '# FUNCAO: Coletar inventario',
    '# ============================================================',
    'function Collect-Inventory {',
    '    $hostname = $env:COMPUTERNAME',
    '    $osInfo = Get-CimInstance Win32_OperatingSystem',
    '    $operatingSystem = ($osInfo.Caption + " " + $osInfo.Version).Trim()',
    '    $osCaption = $osInfo.Caption',
    '    $isServer = $osCaption -match "Server"',
    '    $battery = Get-CimInstance Win32_Battery',
    '    $isNotebook = $null -ne $battery',
    '    if ($isServer) {',
    '        $assetType = "Servidor"',
    '    } elseif ($isNotebook) {',
    '        $assetType = "Notebook"',
    '    } else {',
    '        $assetType = "Workstation"',
    '    }',
    '    $networkAdapters = Get-NetIPConfiguration | Where-Object { $null -ne $_.IPv4DefaultGateway -and $_.NetAdapter.Status -eq "Up" }',
    '    $ipLocal = ($networkAdapters | Select-Object -First 1).IPv4Address.IPAddress',
    '    if (-not $ipLocal) {',
    '        $ipLocal = (Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.PrefixOrigin -eq "Dhcp" -or $_.PrefixOrigin -eq "Manual" } | Select-Object -First 1).IPAddress',
    '    }',
    '    $cs = Get-CimInstance Win32_ComputerSystem',
    '    $manufacturer = $cs.Manufacturer',
    '    $model = $cs.Model',
    '    $bios = Get-CimInstance Win32_BIOS',
    '    $serialNumber = $bios.SerialNumber',
    '    $cpuInfo = Get-CimInstance Win32_Processor',
    '    $cpu = ($cpuInfo | Select-Object -First 1).Name',
    '    $totalRAM = [math]::Round($cs.TotalPhysicalMemory / 1GB, 0)',
    '    $ram = "$totalRAM GB"',
    '    $disks = Get-CimInstance Win32_DiskDrive',
    '    $diskSizes = $disks | ForEach-Object { [math]::Round($_.Size / 1GB, 0).ToString() + "GB" }',
    '    $disk = ($diskSizes -join " + ")',
    '    return @{',
    '        client_id         = "' + clientId + '"',
    '        hostname          = $hostname',
    '        asset_type        = $assetType',
    '        operating_system  = $operatingSystem',
    '        ip_local          = $ipLocal',
    '        manufacturer      = $manufacturer',
    '        model             = $model',
    '        serial_number     = $serialNumber',
    '        cpu               = $cpu',
    '        ram               = $ram',
    '        disk              = $disk',
    '        agent_version     = "2.0.0"',
    '        collected_at      = (Get-Date).ToString("yyyy-MM-ddTHH:mm:ssZ")',
    '    }',
    '}',
    '',
    '# ============================================================',
    '# FUNCAO: Enviar inventario para a API da TEC.IN MSP',
    '# ============================================================',
    'function Send-Inventory {',
    '    param($AssetData)',
    '    $json = $AssetData | ConvertTo-Json -Depth 3',
    '    try {',
    '        $response = Invoke-RestMethod -Uri "' + apiUrl + '" -Method POST -ContentType "application/json" -Body $json -TimeoutSec 30',
    '        return $response',
    '    } catch {',
    '        Write-Host "Erro ao enviar dados: $_" -ForegroundColor Red',
    '        return $null',
    '    }',
    '}',
    '',
    '# ============================================================',
    '# PASSO 1: Coletar e enviar inventario agora',
    '# ============================================================',
    'Write-Host "[1/3] Coletando informacoes do equipamento..." -ForegroundColor Yellow',
    '$asset = Collect-Inventory',
    'Write-Host "   Hostname: $($asset.hostname)" -ForegroundColor White',
    'Write-Host "   Tipo: $($asset.asset_type)" -ForegroundColor White',
    'Write-Host "   SO: $($asset.operating_system)" -ForegroundColor White',
    'Write-Host "   IP: $($asset.ip_local)" -ForegroundColor White',
    'Write-Host "   CPU: $($asset.cpu)" -ForegroundColor White',
    'Write-Host "   RAM: $($asset.ram)" -ForegroundColor White',
    'Write-Host ""',
    'Write-Host "[2/3] Enviando inventario para TEC.IN MSP..." -ForegroundColor Yellow',
    '$result = Send-Inventory -AssetData $asset',
    'if ($result -and $result.success) {',
    '    Write-Host "   Inventario enviado com sucesso!" -ForegroundColor Green',
    '    if ($result.asset_id) {',
    '        Write-Host "   ID do ativo: $($result.asset_id)" -ForegroundColor Green',
    '    }',
    '} else {',
    '    Write-Host "   Aviso: nao foi possivel enviar agora (o agente tentara novamente)." -ForegroundColor Yellow',
    '    Write-Host "   Erro: $($result.error)" -ForegroundColor DarkGray',
    '}',
    '',
    '# ============================================================',
    '# PASSO 3: Instalar tarefa agendada para rodar em segundo plano',
    '# ============================================================',
    'Write-Host ""',
    'Write-Host "[3/3] Instalando agente em segundo plano..." -ForegroundColor Yellow',
    '',
    '$installDir = "C:\\Program Files\\TECIN-MSP"',
    'if (-not (Test-Path $installDir)) {',
    '    New-Item -ItemType Directory -Path $installDir -Force | Out-Null',
    '}',
    '',
    '# Copiar este script para o diretorio de instalacao',
    '$agentScriptPath = Join-Path $installDir "agente-tecin.ps1"',
    'Copy-Item -Path $PSCommandPath -Destination $agentScriptPath -Force',
    '',
    '# Remover tarefa existente e criar nova',
    '$taskName = "TECIN_MSP_Agente_Inventario"',
    'Unregister-ScheduledTask -TaskName $taskName -Confirm:$false -ErrorAction SilentlyContinue',
    '',
    '$action = New-ScheduledTaskAction -Execute "powershell.exe" -Argument "-ExecutionPolicy Bypass -WindowStyle Hidden -File $agentScriptPath"',
    '$trigger1 = New-ScheduledTaskTrigger -AtLogOn',
    '$trigger2 = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(5) -RepetitionInterval (New-TimeSpan -Hours 6) -RepetitionDuration (New-TimeSpan -Days 3650)',
    '$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Minutes 10)',
    'Register-ScheduledTask -TaskName $taskName -Action $action -Trigger @($trigger1, $trigger2) -Settings $settings -Description "Agente de inventario TEC.IN MSP - coleta e envia dados a cada 6 horas" -Force | Out-Null',
    '',
    'Write-Host "   Agente instalado em: $installDir" -ForegroundColor Green',
    'Write-Host "   Tarefa agendada: $taskName" -ForegroundColor Green',
    'Write-Host "   Frequencia: a cada 6 horas + ao iniciar sessao" -ForegroundColor White',
    'Write-Host ""',
    'Write-Host "========================================" -ForegroundColor Cyan',
    'Write-Host " Instalacao concluida!" -ForegroundColor Green',
    'Write-Host "========================================" -ForegroundColor Cyan',
    'Write-Host ""',
    'Write-Host " O agente esta rodando em segundo plano." -ForegroundColor White',
    'Write-Host " Os dados do equipamento apareceram automaticamente" -ForegroundColor White',
    'Write-Host " no painel da TEC.IN MSP." -ForegroundColor White',
    'Write-Host ""',
    'Write-Host " Para desinstalar:" -ForegroundColor DarkGray',
    'Write-Host "   Unregister-ScheduledTask -TaskName \'TECIN_MSP_Agente_Inventario\' -Confirm:$false" -ForegroundColor DarkGray',
    'Write-Host "   Remove-Item \'C:\\Program Files\\TECIN-MSP\' -Recurse -Force" -ForegroundColor DarkGray',
    'Write-Host ""',
  ];

  return batHeader + ps1Lines.join('\n');
}