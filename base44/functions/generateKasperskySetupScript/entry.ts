import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';

const LATEST_AGENT_VERSION = "4.6.8";

Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') {
      return Response.json({ success: false, error: 'Method not allowed' }, { status: 200 });
    }

    const base44 = createClientFromRequest(req);
    const { client_id } = await req.json();

    if (!client_id) {
      return Response.json({ success: false, error: 'client_id é obrigatório' }, { status: 200 });
    }

    const client = await base44.asServiceRole.entities.Client.get(client_id).catch(() => null);
    if (!client) {
      return Response.json({ success: false, error: 'Cliente não encontrado' }, { status: 200 });
    }

    const clientName = client.name || 'Cliente';
    const batHeader = [
      '@echo off',
      'chcp 65001 >nul',
      ':: TEC.IN MSP - Configurador de Exclusoes do Kaspersky',
      `:: Empresa: ${clientName}`,
      'set "PS1FILE=%TEMP%\\tecin_kaspersky_setup.ps1"',
      'more +10 "%~f0" > "%PS1FILE%"',
      'powershell -ExecutionPolicy Bypass -NoProfile -File "%PS1FILE%"',
      'del "%PS1FILE%" >nul 2>&1',
      'pause',
      'exit /b',
    ].join('\r\n');

    const ps1 = buildKasperskySetupScript(clientName);
    return Response.json({ success: true, script: batHeader + '\r\n' + ps1 });
  } catch (error) {
    return Response.json({ success: false, error: error.message }, { status: 200 });
  }
});

function buildKasperskySetupScript(clientName) {
  const L = [];

  L.push('# ============================================================');
  L.push('# TEC.IN MSP - Configurador de Exclusoes do Kaspersky');
  L.push(`# Empresa: ${clientName}`);
  L.push('# ============================================================');
  L.push('');
  L.push('$ErrorActionPreference = "SilentlyContinue"');
  L.push('');
  L.push('# Caminhos do agente TEC.IN que devem ser excluidos:');
  L.push('$tempPath = $env:TEMP');
  L.push('$EXCLUSIONS = @(');
  L.push('    "C:\\Program Files\\TECIN-MSP"');
  L.push('    "C:\\Program Files\\TECIN-MSP\\agente-tecin.ps1"');
  L.push('    "C:\\Program Files\\TECIN-MSP\\chat-monitor.ps1"');
  L.push('    "C:\\Program Files\\TECIN-MSP\\activity-monitor.ps1"');
  L.push('    "C:\\Program Files\\TECIN-MSP\\*.vbs"');
  L.push('    "C:\\ProgramData\\Microsoft\\Windows\\Start Menu\\Programs\\Startup\\TECIN-MSP-Chat.vbs"');
  L.push('    "C:\\ProgramData\\Microsoft\\Windows\\Start Menu\\Programs\\Startup\\TECIN-MSP-Activity.vbs"');
  L.push('    "$tempPath\\tecin_*"');
  L.push('    "$tempPath\\tecin_*.ps1"');
  L.push('    "$tempPath\\tecin_*.vbs"');
  L.push('    "$tempPath\\tecin_*.bat"');
  L.push(')');
  L.push('');
  L.push('# Tentar auto-elevar para admin');
  L.push('if (-not ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {');
  L.push('    Write-Host "Solicitando privilegios de administrador..." -ForegroundColor Yellow');
  L.push('    Start-Process powershell.exe "-ExecutionPolicy Bypass -File $PSCommandPath" -Verb RunAs');
  L.push('    exit');
  L.push('}');
  L.push('');
  L.push('Add-Type -AssemblyName System.Windows.Forms');
  L.push('Add-Type -AssemblyName System.Drawing');
  L.push('');
  L.push('# --- Detectar Kaspersky ---');
  L.push('$kasperskyPath = ""');
  L.push('$kasperskyName = ""');
  L.push('$searchPaths = @(');
  L.push('    "${env:ProgramFiles(x86)}\\Kaspersky Lab",');
  L.push('    "${env:ProgramFiles}\\Kaspersky Lab",');
  L.push('    "${env:ProgramFiles(x86)}\\KasperskyLab",');
  L.push('    "${env:ProgramFiles}\\KasperskyLab"');
  L.push(')');
  L.push('foreach ($basePath in $searchPaths) {');
  L.push('    if (Test-Path $basePath) {');
  L.push('        $avpExe = Get-ChildItem -Path $basePath -Recurse -Filter "avp.exe" -ErrorAction SilentlyContinue | Select-Object -First 1');
  L.push('        if ($avpExe) {');
  L.push('            $kasperskyPath = $avpExe.FullName');
  L.push('            $kasperskyName = $avpExe.Directory.Name');
  L.push('            break');
  L.push('        }');
  L.push('    }');
  L.push('}');
  L.push('');
  L.push('Write-Host ""');
  L.push('Write-Host "========================================" -ForegroundColor Cyan');
  L.push('Write-Host " TEC.IN MSP - Configurador Kaspersky" -ForegroundColor Cyan');
  L.push('Write-Host "========================================" -ForegroundColor Cyan');
  L.push('');
  L.push('if ($kasperskyPath) {');
  L.push('    Write-Host "Kaspersky detectado: $kasperskyName" -ForegroundColor Green');
  L.push('    Write-Host "Caminho: $kasperskyPath" -ForegroundColor White');
  L.push('} else {');
  L.push('    Write-Host "Kaspersky nao encontrado automaticamente." -ForegroundColor Yellow');
  L.push('    Write-Host "Voce podera configurar manualmente usando as instrucoes." -ForegroundColor White');
  L.push('}');
  L.push('');
  L.push('# --- Tentar abrir as configuracoes do Kaspersky ---');
  L.push('if ($kasperskyPath) {');
  L.push('    Write-Host "Abrindo configuracoes do Kaspersky..." -ForegroundColor Yellow');
  L.push('    try {');
  L.push('        Start-Process -FilePath $kasperskyPath -ArgumentList "/open-settings Exclusions" -ErrorAction SilentlyContinue');
  L.push('    } catch {');
  L.push('        try { Start-Process -FilePath $kasperskyPath } catch { }');
  L.push('    }');
  L.push('    Start-Sleep -Seconds 3');
  L.push('}');
  L.push('');
  L.push('# --- Copiar caminhos para a area de transferencia ---');
  L.push('$clipboardText = $EXCLUSIONS -join "`r`n"');
  L.push('try {');
  L.push('    [System.Windows.Forms.Clipboard]::SetText($clipboardText)');
  L.push('    $copied = $true');
  L.push('} catch { $copied = $false }');
  L.push('');
  L.push('# --- Mostrar instrucoes na tela ---');
  L.push('$form = New-Object System.Windows.Forms.Form');
  L.push('$form.Text = "TEC.IN MSP - Configurar Kaspersky"');
  L.push('$form.Size = New-Object System.Drawing.Size(600, 620)');
  L.push('$form.StartPosition = "CenterScreen"');
  L.push('$form.FormBorderStyle = "FixedDialog"');
  L.push('$form.MaximizeBox = $false; $form.MinimizeBox = $false');
  L.push('$form.BackColor = [System.Drawing.Color]::White');
  L.push('');
  L.push('# Header');
  L.push('$header = New-Object System.Windows.Forms.Panel');
  L.push('$header.Location = New-Object System.Drawing.Point(0, 0)');
  L.push('$header.Size = New-Object System.Drawing.Size(600, 70)');
  L.push('$header.BackColor = [System.Drawing.Color]::FromArgb(230, 71, 41)');
  L.push('$form.Controls.Add($header)');
  L.push('$title = New-Object System.Windows.Forms.Label');
  L.push('$title.Text = "Exclusoes do Kaspersky"');
  L.push('$title.Font = New-Object System.Drawing.Font("Segoe UI", 16, [System.Drawing.FontStyle]::Bold)');
  L.push('$title.Location = New-Object System.Drawing.Point(20, 8)');
  L.push('$title.Size = New-Object System.Drawing.Size(560, 30)');
  L.push('$title.ForeColor = [System.Drawing.Color]::White');
  L.push('$header.Controls.Add($title)');
  L.push('$subtitle = New-Object System.Windows.Forms.Label');
  L.push('$subtitle.Text = "TEC.IN MSP - Agente de Inventario"');
  L.push('$subtitle.Font = New-Object System.Drawing.Font("Segoe UI", 10)');
  L.push('$subtitle.Location = New-Object System.Drawing.Point(20, 40)');
  L.push('$subtitle.Size = New-Object System.Drawing.Size(560, 25)');
  L.push('$subtitle.ForeColor = [System.Drawing.Color]::FromArgb(255, 220, 210)');
  L.push('$header.Controls.Add($subtitle)');
  L.push('');
  L.push('# Status do Kaspersky');
  L.push('$kaspLabel = New-Object System.Windows.Forms.Label');
  L.push('if ($kasperskyPath) {');
  L.push('    $kaspLabel.Text = "[OK] Kaspersky detectado: $kasperskyName"');
  L.push('    $kaspLabel.ForeColor = [System.Drawing.Color]::FromArgb(0, 128, 0)');
  L.push('} else {');
  L.push('    $kaspLabel.Text = "[!] Kaspersky nao detectado automaticamente - configure manualmente"');
  L.push('    $kaspLabel.ForeColor = [System.Drawing.Color]::FromArgb(200, 100, 0)');
  L.push('}');
  L.push('$kaspLabel.Font = New-Object System.Drawing.Font("Segoe UI", 9)');
  L.push('$kaspLabel.Location = New-Object System.Drawing.Point(20, 80)');
  L.push('$kaspLabel.Size = New-Object System.Drawing.Size(560, 25)');
  L.push('$form.Controls.Add($kaspLabel)');
  L.push('');
  L.push('# Instrucoes');
  L.push('$instTitle = New-Object System.Windows.Forms.Label');
  L.push('$instTitle.Text = "PASSO A PASSO:"');
  L.push('$instTitle.Font = New-Object System.Drawing.Font("Segoe UI", 10, [System.Drawing.FontStyle]::Bold)');
  L.push('$instTitle.Location = New-Object System.Drawing.Point(20, 110)');
  L.push('$instTitle.Size = New-Object System.Drawing.Size(560, 25)');
  L.push('$instTitle.ForeColor = [System.Drawing.Color]::FromArgb(30, 58, 80)');
  L.push('$form.Controls.Add($instTitle)');
  L.push('');
  L.push('$steps = @(');
  L.push('    "IMPORTANTE: Execute este script ANTES de instalar o agente TEC.IN!"');
  L.push('    ""');
  L.push('    "1. O Kaspersky ja foi aberto (se detectado). Se nao abriu, abra manualmente."');
  L.push('    "2. Va em Configuracoes (icone de engrenagem no canto inferior)."');
  L.push('    "3. Va em \'Prevencao de Ameacas\' > \'Zona de Confianca\'."');
  L.push('    "4. Em \'Exclusoes\', clique em \'Gerenciar Exclusoes\'."');
  L.push('    "5. Clique em \'Adicionar\' e cole cada caminho abaixo (um por vez):"');
  L.push('    "6. Repita para TODOS os caminhos listados (incluindo os da pasta Temp)."');
  L.push('    "7. Va tambem em \'Prevencao de Intrusoes\' > \'Configuracoes\'."');
  L.push('    "8. Adicione os MESMOS caminhos nas exclusoes de Prevencao de Intrusoes."');
  L.push('    "9. Va em \'Antivirus de Arquivos\' > \'Configuracoes\'."');
  L.push('    "10. Adicione os MESMOS caminhos nas exclusoes do Antivirus de Arquivos."');
  L.push('    "11. Salve, feche o Kaspersky e DEPOIS instale o agente TEC.IN."');
  L.push(')');
  L.push('$y = 135');
  L.push('foreach ($step in $steps) {');
  L.push('    $lbl = New-Object System.Windows.Forms.Label');
  L.push('    $lbl.Text = $step');
  L.push('    $lbl.Font = New-Object System.Drawing.Font("Segoe UI", 9)');
  L.push('    $lbl.Location = New-Object System.Drawing.Point(20, $y)');
  L.push('    $lbl.Size = New-Object System.Drawing.Size(560, 20)');
  L.push('    $lbl.ForeColor = [System.Drawing.Color]::FromArgb(50, 50, 50)');
  L.push('    $form.Controls.Add($lbl)');
  L.push('    $y += 22');
  L.push('}');
  L.push('');
  L.push('# Caminhos para excluir');
  L.push('$pathsTitle = New-Object System.Windows.Forms.Label');
  L.push('$pathsTitle.Text = "CAMINHOS PARA ADICIONAR NAS EXCLUSOES:"');
  L.push('$pathsTitle.Font = New-Object System.Drawing.Font("Segoe UI", 9, [System.Drawing.FontStyle]::Bold)');
  L.push('$pathsTitle.Location = New-Object System.Drawing.Point(20, $y + 5)');
  L.push('$pathsTitle.Size = New-Object System.Drawing.Size(560, 20)');
  L.push('$pathsTitle.ForeColor = [System.Drawing.Color]::FromArgb(230, 71, 41)');
  L.push('$form.Controls.Add($pathsTitle)');
  L.push('$y += 27');
  L.push('');
  L.push('$pathsTextBox = New-Object System.Windows.Forms.TextBox');
  L.push('$pathsTextBox.Multiline = $true');
  L.push('$pathsTextBox.ScrollBars = "Vertical"');
  L.push('$pathsTextBox.ReadOnly = $true');
  L.push('$pathsTextBox.Font = New-Object System.Drawing.Font("Consolas", 9)');
  L.push('$pathsTextBox.Text = $clipboardText');
  L.push('$pathsTextBox.Location = New-Object System.Drawing.Point(20, $y)');
  L.push('$pathsTextBox.Size = New-Object System.Drawing.Size(540, 110)');
  L.push('$pathsTextBox.BackColor = [System.Drawing.Color]::FromArgb(248, 248, 248)');
  L.push('$form.Controls.Add($pathsTextBox)');
  L.push('$y += 120');
  L.push('');
  L.push('# Botao copiar');
  L.push('$btnCopy = New-Object System.Windows.Forms.Button');
  L.push('$btnCopy.Text = "Copiar Caminhos"');
  L.push('$btnCopy.Location = New-Object System.Drawing.Point(20, $y)');
  L.push('$btnCopy.Size = New-Object System.Drawing.Size(180, 35)');
  L.push('$btnCopy.BackColor = [System.Drawing.Color]::FromArgb(230, 71, 41)');
  L.push('$btnCopy.ForeColor = [System.Drawing.Color]::White');
  L.push('$btnCopy.FlatStyle = "Flat"');
  L.push('$btnCopy.Font = New-Object System.Drawing.Font("Segoe UI", 10, [System.Drawing.FontStyle]::Bold)');
  L.push('$btnCopy.Add_Click({');
  L.push('    [System.Windows.Forms.Clipboard]::SetText($pathsTextBox.Text)');
  L.push('    $btnCopy.Text = "Copiado!"');
  L.push('    Start-Sleep -Seconds 2');
  L.push('    $btnCopy.Text = "Copiar Caminhos"');
  L.push('})');
  L.push('$form.Controls.Add($btnCopy)');
  L.push('');
  L.push('# Botao reabrir Kaspersky');
  L.push('if ($kasperskyPath) {');
  L.push('    $btnOpenKasp = New-Object System.Windows.Forms.Button');
  L.push('    $btnOpenKasp.Text = "Reabrir Kaspersky"');
  L.push('    $btnOpenKasp.Location = New-Object System.Drawing.Point(210, $y)');
  L.push('    $btnOpenKasp.Size = New-Object System.Drawing.Size(170, 35)');
  L.push('    $btnOpenKasp.BackColor = [System.Drawing.Color]::FromArgb(30, 58, 80)');
  L.push('    $btnOpenKasp.ForeColor = [System.Drawing.Color]::White');
  L.push('    $btnOpenKasp.FlatStyle = "Flat"');
  L.push('    $btnOpenKasp.Font = New-Object System.Drawing.Font("Segoe UI", 10, [System.Drawing.FontStyle]::Bold)');
  L.push('    $btnOpenKasp.Add_Click({');
  L.push('        try { Start-Process -FilePath $kasperskyPath -ArgumentList "/open-settings Exclusions" } catch { Start-Process -FilePath $kasperskyPath }');
  L.push('    })');
  L.push('    $form.Controls.Add($btnOpenKasp)');
  L.push('}');
  L.push('');
  L.push('# Botao fechar');
  L.push('$btnClose = New-Object System.Windows.Forms.Button');
  L.push('$btnClose.Text = "Fechar"');
  L.push('$btnClose.Location = New-Object System.Drawing.Point(390, $y)');
  L.push('$btnClose.Size = New-Object System.Drawing.Size(170, 35)');
  L.push('$btnClose.FlatStyle = "Flat"');
  L.push('$btnClose.Font = New-Object System.Drawing.Font("Segoe UI", 10)');
  L.push('$btnClose.Add_Click({ $form.Close() })');
  L.push('$form.Controls.Add($btnClose)');
  L.push('');
  L.push('Write-Host ""');
  L.push('Write-Host "Janela de instrucoes aberta. Siga os passos na tela." -ForegroundColor Green');
  L.push('if ($copied) { Write-Host "Caminhos copiados para a area de transferencia!" -ForegroundColor Green }');
  L.push('');
  L.push('$form.ShowDialog() | Out-Null');
  L.push('');

  return L.join('\n');
}