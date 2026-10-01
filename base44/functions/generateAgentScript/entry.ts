import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';

const AGENT_VERSION = "4.10.10";
// Release 4.10.10: snapshots completos com objetos imutaveis reutilizados; pastas recursivas incluindo OneDrive; progresso limitado a 30s.

async function sha256Hex(value: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

function crc32(data: Uint8Array) {
  let crc = 0xffffffff;
  for (const byte of data) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function concatBytes(parts: Uint8Array[]) {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const result = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
}

function zipHeader(size: number) {
  return new Uint8Array(size);
}

function writeU16(target: Uint8Array, offset: number, value: number) {
  new DataView(target.buffer, target.byteOffset, target.byteLength).setUint16(offset, value, true);
}

function writeU32(target: Uint8Array, offset: number, value: number) {
  new DataView(target.buffer, target.byteOffset, target.byteLength).setUint32(offset, value >>> 0, true);
}

function buildInstallerZip(files: Array<{ name: string; content: string }>) {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  const now = new Date();
  const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const dosDate = ((Math.max(1980, now.getFullYear()) - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  let localOffset = 0;

  for (const file of files) {
    const name = encoder.encode(file.name);
    const data = encoder.encode(file.content);
    const checksum = crc32(data);
    const local = zipHeader(30);
    writeU32(local, 0, 0x04034b50);
    writeU16(local, 4, 20);
    writeU16(local, 6, 0x0800);
    writeU16(local, 8, 0);
    writeU16(local, 10, dosTime);
    writeU16(local, 12, dosDate);
    writeU32(local, 14, checksum);
    writeU32(local, 18, data.length);
    writeU32(local, 22, data.length);
    writeU16(local, 26, name.length);
    writeU16(local, 28, 0);
    localParts.push(local, name, data);

    const central = zipHeader(46);
    writeU32(central, 0, 0x02014b50);
    writeU16(central, 4, 20);
    writeU16(central, 6, 20);
    writeU16(central, 8, 0x0800);
    writeU16(central, 10, 0);
    writeU16(central, 12, dosTime);
    writeU16(central, 14, dosDate);
    writeU32(central, 16, checksum);
    writeU32(central, 20, data.length);
    writeU32(central, 24, data.length);
    writeU16(central, 28, name.length);
    writeU16(central, 30, 0);
    writeU16(central, 32, 0);
    writeU16(central, 34, 0);
    writeU16(central, 36, 0);
    writeU32(central, 38, 0);
    writeU32(central, 42, localOffset);
    centralParts.push(central, name);
    localOffset += local.length + name.length + data.length;
  }

  const localBytes = concatBytes(localParts);
  const centralBytes = concatBytes(centralParts);
  const end = zipHeader(22);
  writeU32(end, 0, 0x06054b50);
  writeU16(end, 4, 0);
  writeU16(end, 6, 0);
  writeU16(end, 8, files.length);
  writeU16(end, 10, files.length);
  writeU32(end, 12, centralBytes.length);
  writeU32(end, 16, localBytes.length);
  writeU16(end, 20, 0);
  return concatBytes([localBytes, centralBytes, end]);
}

function bytesToBase64(bytes: Uint8Array) {
  const chunks: string[] = [];
  const chunkSize = 0x8000;
  for (let index = 0; index < bytes.length; index += chunkSize) {
    chunks.push(String.fromCharCode(...bytes.subarray(index, index + chunkSize)));
  }
  return btoa(chunks.join(''));
}

function jsonUtf8(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
}

Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') {
      return jsonUtf8({ success: false, error: 'Method not allowed' });
    }

    const base44 = createClientFromRequest(req);
    const { client_id, agent_version } = await req.json();

    if (!client_id) {
      return jsonUtf8({ success: false, error: 'client_id é obrigatório' });
    }

    const client = await base44.asServiceRole.entities.Client.get(client_id).catch(() => null);
    if (!client) {
      return jsonUtf8({ success: false, error: 'Cliente não encontrado' });
    }

    const clientName = client.name || 'Cliente';
    const clientCompany = client.company || clientName;

    const API_BASE = 'https://base44.app/api/apps/6a4bce411a4d574894ff6f46/functions';
    const urls = {
      register: `${API_BASE}/registerAssetFromAgent`,
      check: `${API_BASE}/checkRefreshRequest`,
      confirmRemoval: `${API_BASE}/confirmAgentRemoval`,
      activity: `${API_BASE}/submitAssetActivity`,
      taskPoll: `${API_BASE}/pollAssetTasks`,
      taskSubmit: `${API_BASE}/submitTaskResult`,
      update: `${API_BASE}/generateAgentScript`,
      checkBlock: `${API_BASE}/checkUserBlockSchedule`,
      chatPoll: `${API_BASE}/pollAssetChat`,
      chatConfirm: `${API_BASE}/confirmChatDelivery`,
      backupCancellation: `${API_BASE}/checkBackupCancellation`,
    };

    const activityMonitorB64 = buildActivityMonitorBase64(client_id, urls.activity, urls.check);
    const payload = buildPs1Script(client_id, clientName, clientCompany, AGENT_VERSION, urls, activityMonitorB64);
    const script = buildLegacyBatInstaller(payload, AGENT_VERSION);
    const payloadSha256 = await sha256Hex(payload);
    const installCmd = buildInstallCmd(AGENT_VERSION);
    const readme = [
      `TEC.IN MSP - Agente Sentix AI v${AGENT_VERSION}`,
      '',
      '1. Extraia todos os arquivos deste ZIP.',
      '2. Clique com o botao direito em instalar-agente.cmd e escolha Executar como administrador.',
      '3. Nao execute arquivos diretamente de dentro do ZIP.',
      '',
      `SHA-256 do payload agente-tecin.ps1: ${payloadSha256}`,
      '',
      'O instalador e transparente: o script PowerShell fica separado do iniciador CMD.',
    ].join('\r\n');
    const installerZip = buildInstallerZip([
      { name: 'instalar-agente.cmd', content: installCmd },
      { name: 'agente-tecin.ps1', content: payload },
      { name: 'LEIA-ME.txt', content: readme },
    ]);

    const commonResponse = {
      success: true,
      version: AGENT_VERSION,
      // Agentes anteriores à 4.10.1 extraem o BAT legado e alteram bytes antes da validação.
      // Eles já autenticaram a chamada com o segredo compartilhado; omitimos o SHA apenas
      // nesta migração. Agentes 4.10.1+ informam a versão e mantêm a verificação obrigatória.
      payload_sha256: agent_version ? payloadSha256 : null,
    };
    if (req.headers.get('x-agent-secret')) {
      return jsonUtf8({
        ...commonResponse,
        // Mantido somente para agentes antigos que ainda extraem o marcador do BAT.
        script,
        // Agentes novos atualizam diretamente este payload, sem ScriptBlock/arquivo BAT embutido.
        payload,
      });
    }
    return jsonUtf8({
      ...commonResponse,
      // Fallback garante atualizacao de agentes legados caso um proxy remova o cabecalho customizado.
      script,
      payload,
      installer_zip_base64: bytesToBase64(installerZip),
      installer_filename: `agente-tecin-v${AGENT_VERSION}.zip`,
    });
  } catch (error) {
    return jsonUtf8({ success: false, error: error.message });
  }
});

function buildLegacyBatInstaller(ps1: string, version: string) {
  const batHeader = [
    '@echo off',
    'chcp 65001 >nul',
    `:: TEC.IN MSP - Agente de Inventario v${version}`,
    ':: Se o Windows exibir "O Windows protegeu o seu PC":',
    '::   Clique em "Mais informacoes" > "Executar mesmo assim"',
    ':: IMPORTANTE: Execute o "Script Kaspersky" ANTES deste instalador',
    ':: se a maquina tiver Kaspersky Small Office Security instalado.',
    'net session >nul 2>&1',
    'if %errorlevel% neq 0 (',
    '  powershell -NoProfile -Command "Start-Process -FilePath \'%~f0\' -Verb RunAs"',
    // Agentes <= 4.9.1 procuram o PRIMEIRO "exit /b" para extrair o payload.
    // Portanto, deve existir apenas o exit /b imediatamente anterior ao marcador.
    '  goto :eof',
    ')',
    'set "TECIN_BATFILE=%~f0"',
    'powershell -ExecutionPolicy Bypass -NoProfile -Command "$raw=[System.IO.File]::ReadAllText($env:TECIN_BATFILE); $marker=\'# __TECIN_\'+\'PAYLOAD_START__\'; $idx=$raw.IndexOf($marker); if($idx -lt 0){exit 2}; $src=$raw.Substring($idx+$marker.Length).TrimStart([char[]]@(13,10)); $global:TECIN_SELF_SOURCE=$src; & ([ScriptBlock]::Create($src))"',
    'pause',
    'exit /b',
    '# __TECIN_PAYLOAD_START__',
  ].join('\r\n');

  return batHeader + '\r\n' + ps1;
}

function buildInstallCmd(version: string) {
  return [
    '@echo off',
    'setlocal',
    'chcp 65001 >nul',
    `title TEC.IN MSP - Instalador do Agente v${version}`,
    'net session >nul 2>&1',
    'if %errorlevel% neq 0 (',
    '  echo Solicitando permissao de administrador...',
    "  powershell.exe -NoProfile -Command \"Start-Process -FilePath '%~f0' -Verb RunAs\"",
    '  goto :eof',
    ')',
    'set "TECIN_SCRIPT=%~dp0agente-tecin.ps1"',
    'if not exist "%TECIN_SCRIPT%" (',
    '  echo ERRO: agente-tecin.ps1 nao foi encontrado nesta pasta.',
    '  echo Extraia todos os arquivos do ZIP antes de executar.',
    '  pause',
    '  exit /b 2',
    ')',
    'echo Instalando o agente TEC.IN MSP...',
    'powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%TECIN_SCRIPT%"',
    'set "TECIN_EXIT=%errorlevel%"',
    'if not "%TECIN_EXIT%"=="0" echo A instalacao terminou com erro %TECIN_EXIT%.',
    'pause',
    'exit /b %TECIN_EXIT%',
  ].join('\r\n');
}

function buildPs1Script(clientId, clientName, clientCompany, version, urls, activityMonitorB64) {
  const L = [];

  // ============================================================
  // HEADER / CONFIG
  // ============================================================
  L.push('# ============================================================');
  L.push(`# TEC.IN MSP - Agente de Inventario v${version}`);
  L.push(`# Empresa: ${clientName} (${clientCompany})`);
  L.push(`# Client ID: ${clientId}`);
  L.push('# ============================================================');
  L.push('');
  L.push('param([switch]$Heartbeat, [switch]$Silent, [switch]$UpdateTasks, [switch]$CancelMonitor)');
  L.push('');
  L.push(`$AGENT_VERSION = "${version}"`);
  L.push(`$CLIENT_ID = "${clientId}"`);
  L.push('$INSTALL_DIR = "C:\\Program Files\\TECIN-MSP"');
  L.push('$SCRIPT_PATH = Join-Path $INSTALL_DIR "agente-tecin.ps1"');
  L.push(`$URL_REGISTER = "${urls.register}"`);
  L.push(`$URL_CHECK = "${urls.check}"`);
  L.push(`$URL_CONFIRM_REMOVAL = "${urls.confirmRemoval}"`);
  L.push(`$URL_TASK_POLL = "${urls.taskPoll}"`);
  L.push(`$URL_TASK_SUBMIT = "${urls.taskSubmit}"`);
  L.push(`$URL_UPDATE = "${urls.update}"`);
  L.push(`$URL_ACTIVITY = "${urls.activity}"`);
  L.push(`$URL_CHECK_BLOCK = "${urls.checkBlock}"`);
  L.push(`$URL_CHAT_POLL = "${urls.chatPoll}"`);
  L.push(`$URL_CHAT_CONFIRM = "${urls.chatConfirm}"`);
  L.push(`$URL_BACKUP_CANCELLATION = "${urls.backupCancellation}"`);
  L.push(`$AGENT_SECRET = "${Deno.env.get('AGENT_SHARED_SECRET') || ''}"`);
  L.push('');
  L.push('$ErrorActionPreference = "SilentlyContinue"');
  L.push('[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12');
  L.push('');
  L.push('# --- Win32 API carregada somente quando uma sessao interativa realmente precisa ser iniciada ---');
  L.push('function Initialize-WTSInterop {');
  L.push('    if ("WTSLaunch" -as [type]) { return $true }');
  L.push('    try {');
  L.push('Add-Type @"');
  L.push('using System;');
  L.push('using System.Collections.Generic;');
  L.push('using System.Runtime.InteropServices;');
  L.push('public class WTSLaunch {');
  L.push('    [DllImport("kernel32.dll")]');
  L.push('    public static extern uint WTSGetActiveConsoleSessionId();');
  L.push('    [DllImport("wtsapi32.dll")]');
  L.push('    public static extern bool WTSQueryUserToken(uint sessionId, out IntPtr token);');
  L.push('    [DllImport("wtsapi32.dll")]');
  L.push('    public static extern bool WTSEnumerateSessions(IntPtr hServer, int Reserved, int Version, ref IntPtr ppSessionInfo, ref int pCount);');
  L.push('    [DllImport("wtsapi32.dll", CharSet=CharSet.Unicode, SetLastError=true)]');
  L.push('    public static extern bool WTSQuerySessionInformation(IntPtr hServer, int sessionId, int infoClass, out IntPtr ppBuffer, out int pBytesReturned);');
  L.push('    [DllImport("wtsapi32.dll", SetLastError=true)]');
  L.push('    public static extern bool WTSDisconnectSession(IntPtr hServer, int sessionId, bool bWait);');
  L.push('    [DllImport("wtsapi32.dll")]');
  L.push('    public static extern void WTSFreeMemory(IntPtr pMemory);');
  L.push('    [DllImport("advapi32.dll", SetLastError=true, CharSet=CharSet.Auto)]');
  L.push('    public static extern bool CreateProcessAsUser(IntPtr hToken, string lpApplicationName, string lpCommandLine, IntPtr lpProcessAttributes, IntPtr lpThreadAttributes, bool bInheritHandles, uint dwCreationFlags, IntPtr lpEnvironment, string lpCurrentDirectory, ref STARTUPINFO lpStartupInfo, out PROCESS_INFORMATION lpProcessInformation);');
  L.push('    [DllImport("kernel32.dll")]');
  L.push('    public static extern bool CloseHandle(IntPtr handle);');
  L.push('    [StructLayout(LayoutKind.Sequential)]');
  L.push('    public struct WTS_SESSION_INFO { public Int32 SessionId; public string WinStation; public uint State; }');
  L.push('    [StructLayout(LayoutKind.Sequential)]');
  L.push('    public struct STARTUPINFO { public int cb; public string lpReserved; public string lpDesktop; public string lpTitle; public uint dwX; public uint dwY; public uint dwXSize; public uint dwYSize; public uint dwXCountChars; public uint dwYCountChars; public uint dwFillAttribute; public uint dwFlags; public ushort wShowWindow; public ushort cbReserved2; public IntPtr lpReserved2; public IntPtr hStdInput; public IntPtr hStdOutput; public IntPtr hStdError; }');
  L.push('    [StructLayout(LayoutKind.Sequential)]');
  L.push('    public struct PROCESS_INFORMATION { public IntPtr hProcess; public IntPtr hThread; public uint dwProcessId; public uint dwThreadId; }');
  L.push('    private static string SessionValue(int sessionId, int infoClass) {');
  L.push('        IntPtr buffer = IntPtr.Zero; int bytes = 0;');
  L.push('        try {');
  L.push('            if (!WTSQuerySessionInformation(IntPtr.Zero, sessionId, infoClass, out buffer, out bytes) || buffer == IntPtr.Zero) return "";');
  L.push('            return Marshal.PtrToStringUni(buffer) ?? "";');
  L.push('        } finally { if (buffer != IntPtr.Zero) WTSFreeMemory(buffer); }');
  L.push('    }');
  L.push('    public static string[] GetInteractiveAccounts() {');
  L.push('        var accounts = new List<string>();');
  L.push('        IntPtr sessions = IntPtr.Zero; int count = 0;');
  L.push('        if (!WTSEnumerateSessions(IntPtr.Zero, 0, 1, ref sessions, ref count)) return accounts.ToArray();');
  L.push('        try {');
  L.push('            int size = Marshal.SizeOf(typeof(WTS_SESSION_INFO));');
  L.push('            for (int index = 0; index < count; index++) {');
  L.push('                IntPtr current = IntPtr.Add(sessions, index * size);');
  L.push('                WTS_SESSION_INFO info = (WTS_SESSION_INFO)Marshal.PtrToStructure(current, typeof(WTS_SESSION_INFO));');
  L.push('                string user = SessionValue(info.SessionId, 5);');
  L.push('                string domain = SessionValue(info.SessionId, 7);');
  L.push('                if (String.IsNullOrWhiteSpace(user)) continue;');
  L.push('                string account = String.IsNullOrWhiteSpace(domain) ? user : domain + "\\\\" + user;');
  L.push('                if (!accounts.Exists(value => String.Equals(value, account, StringComparison.OrdinalIgnoreCase))) accounts.Add(account);');
  L.push('            }');
  L.push('        } finally { if (sessions != IntPtr.Zero) WTSFreeMemory(sessions); }');
  L.push('        return accounts.ToArray();');
  L.push('    }');
  L.push('    public static bool DisconnectAccount(string account) {');
  L.push('        if (String.IsNullOrWhiteSpace(account)) return false;');
  L.push('        string normalized = account.Trim();');
  L.push('        int slash = normalized.LastIndexOf("\\\\", StringComparison.Ordinal);');
  L.push('        string targetUser = slash >= 0 ? normalized.Substring(slash + 1) : normalized;');
  L.push('        int at = targetUser.IndexOf("@", StringComparison.Ordinal);');
  L.push('        if (at > 0) targetUser = targetUser.Substring(0, at);');
  L.push('        IntPtr sessions = IntPtr.Zero; int count = 0;');
  L.push('        if (!WTSEnumerateSessions(IntPtr.Zero, 0, 1, ref sessions, ref count)) return false;');
  L.push('        try {');
  L.push('            int size = Marshal.SizeOf(typeof(WTS_SESSION_INFO));');
  L.push('            for (int index = 0; index < count; index++) {');
  L.push('                IntPtr current = IntPtr.Add(sessions, index * size);');
  L.push('                WTS_SESSION_INFO info = (WTS_SESSION_INFO)Marshal.PtrToStructure(current, typeof(WTS_SESSION_INFO));');
  L.push('                string user = SessionValue(info.SessionId, 5);');
  L.push('                string sessionUser = user;');
  L.push('                int sessionAt = sessionUser.IndexOf("@", StringComparison.Ordinal);');
  L.push('                if (sessionAt > 0) sessionUser = sessionUser.Substring(0, sessionAt);');
  L.push('                if (!String.IsNullOrWhiteSpace(sessionUser) && String.Equals(sessionUser, targetUser, StringComparison.OrdinalIgnoreCase)) {');
  L.push('                    return WTSDisconnectSession(IntPtr.Zero, info.SessionId, false);');
  L.push('                }');
  L.push('            }');
  L.push('        } finally { if (sessions != IntPtr.Zero) WTSFreeMemory(sessions); }');
  L.push('        return false;');
  L.push('    }');
  L.push('}');
  L.push('"@ -ErrorAction Stop');
  L.push('        return [bool]("WTSLaunch" -as [type])');
  L.push('    } catch { return $false }');
  L.push('}');
  L.push('');

  // ============================================================
  // AUTO-ELEVACAO (apenas modo interativo)
  // ============================================================
  L.push('# --- Auto-elevacao para Administrador (apenas modo interativo) ---');
  L.push('if (-not $Heartbeat -and -not $Silent -and -not $UpdateTasks) {');
  L.push('    if (-not ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {');
  L.push('        Write-Host "Solicitando privilegios de administrador..." -ForegroundColor Yellow');
  L.push('        Start-Process powershell.exe "-ExecutionPolicy Bypass -File $PSCommandPath" -Verb RunAs');
  L.push('        exit');
  L.push('    }');
  L.push('}');
  L.push('');

  // ============================================================
  // FUNCAO: Collect-Inventory
  // ============================================================
  L.push('# ============================================================');
  L.push('# FUNCAO: Coletar inventario completo');
  L.push('# ============================================================');
  L.push('function Collect-Inventory {');
  L.push('    $hostname = $env:COMPUTERNAME');
  L.push('    $osInfo = Get-CimInstance Win32_OperatingSystem');
  L.push('    $operatingSystem = ($osInfo.Caption + " " + $osInfo.Version).Trim()');
  L.push('    $isServer = $osInfo.Caption -match "Server"');
  L.push('    $battery = Get-CimInstance Win32_Battery');
  L.push('    if ($isServer) { $assetType = "Servidor" }');
  L.push('    elseif ($null -ne $battery) { $assetType = "Notebook" }');
  L.push('    else { $assetType = "Workstation" }');
  L.push('');
  L.push('    # IP Local');
  L.push('    $activeAdapters = Get-NetIPConfiguration | Where-Object { $null -ne $_.IPv4DefaultGateway -and $_.NetAdapter.Status -eq "Up" }');
  L.push('    $ipLocal = ($activeAdapters | Select-Object -First 1).IPv4Address.IPAddress');
  L.push('    if (-not $ipLocal) {');
  L.push('        $ipLocal = (Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.PrefixOrigin -eq "Dhcp" -or $_.PrefixOrigin -eq "Manual" } | Select-Object -First 1).IPAddress');
  L.push('    }');
  L.push('');
  L.push('    # Placas de rede');
  L.push('    $allAdapters = Get-NetAdapter | Where-Object { $_.Status -ne "Not Present" }');
  L.push('    $networkAdaptersList = @()');
  L.push('    foreach ($adapter in $allAdapters) {');
  L.push('        $ipConfig = Get-NetIPAddress -InterfaceIndex $adapter.ifIndex -AddressFamily IPv4 -ErrorAction SilentlyContinue');
  L.push('        $ipAddr = ($ipConfig | Where-Object { $_.PrefixOrigin -eq "Dhcp" -or $_.PrefixOrigin -eq "Manual" } | Select-Object -First 1).IPAddress');
  L.push('        $networkAdaptersList += @{');
  L.push('            name = $adapter.Name; description = $adapter.InterfaceDescription;');
  L.push('            ip_address = $ipAddr; mac_address = $adapter.MacAddress;');
  L.push('            status = $adapter.Status; link_speed = $adapter.LinkSpeed');
  L.push('        }');
  L.push('    }');
  L.push('');
  L.push('    # Programas instalados');
  L.push('    $installedPrograms = @()');
  L.push('    $uninstallKeys = @(');
  L.push('        "HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*",');
  L.push('        "HKLM:\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*",');
  L.push('        "HKCU:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*"');
  L.push('    )');
  L.push('    foreach ($key in $uninstallKeys) {');
  L.push('        $apps = Get-ItemProperty $key -ErrorAction SilentlyContinue');
  L.push('        foreach ($app in $apps) {');
  L.push('            if ($app.DisplayName) {');
  L.push('                $installedPrograms += @{');
  L.push('                    name = $app.DisplayName; version = $app.DisplayVersion;');
  L.push('                    publisher = $app.Publisher; install_date = $app.InstallDate');
  L.push('                }');
  L.push('            }');
  L.push('        }');
  L.push('    }');
  L.push('    $installedPrograms = $installedPrograms | Sort-Object { $_.name } -Unique | Select-Object -First 500');
  L.push('');
  L.push('    # Hardware');
  L.push('    $cs = Get-CimInstance Win32_ComputerSystem');
  L.push('    $loggedInUser = Get-LoggedInUser');
  L.push('');
  L.push('    # Contas e perfis Windows registrados na maquina');
  L.push('    $localUsers = @()');
  L.push('    try {');
  L.push('        $ignoredAccounts = @("administrator", "administrador", "defaultaccount", "guest", "convidado", "wdagutilityaccount")');
  L.push('        $accountRecords = @(Get-CimInstance Win32_UserAccount -Filter "LocalAccount=True" -ErrorAction SilentlyContinue)');
  L.push('        $accountsBySid = @{}');
  L.push('        foreach ($record in $accountRecords) { if ($record.SID) { $accountsBySid[$record.SID] = $record } }');
  L.push('        $profiles = @(Get-CimInstance Win32_UserProfile -ErrorAction SilentlyContinue | Where-Object { -not $_.Special -and $_.LocalPath })');
  L.push('        foreach ($profile in $profiles) {');
  L.push('            $record = $accountsBySid[$profile.SID]');
  L.push('            $account = ""');
  L.push('            if ($record) { $account = "$($record.Domain)\\$($record.Name)" }');
  L.push('            if (-not $account) { try { $account = ([System.Security.Principal.SecurityIdentifier]$profile.SID).Translate([System.Security.Principal.NTAccount]).Value } catch { } }');
  L.push('            $name = if ($record -and $record.Name) { [string]$record.Name } else { Split-Path $profile.LocalPath -Leaf }');
  L.push('            if (-not $account) { $account = "$env:COMPUTERNAME\\$name" }');
  L.push('            if ($name -and ($ignoredAccounts -notcontains $name.ToLower()) -and -not ($record -and $record.Disabled)) {');
  L.push('                $accountDomain = if ($record) { [string]$record.Domain } else { ($account -split "\\\\", 2)[0] }');
  L.push('                $accountFullName = if ($record) { [string]$record.FullName } else { "" }');
  L.push('                $accountIsLocal = [bool]($record -and $record.LocalAccount)');
  L.push('                $localUsers += @{ account = $account; name = $name; domain = $accountDomain; full_name = $accountFullName; sid = [string]$profile.SID; is_local = $accountIsLocal; disabled = $false }');
  L.push('            }');
  L.push('        }');
  L.push('        foreach ($record in ($accountRecords | Where-Object { $_.LocalAccount -and -not $_.Disabled })) {');
  L.push('            $name = [string]$record.Name');
  L.push('            if ($name -and ($ignoredAccounts -notcontains $name.ToLower())) {');
  L.push('                $account = "$($record.Domain)\\$name"');
  L.push('                if (-not ($localUsers | Where-Object { $_.account -ieq $account })) {');
  L.push('                    $localUsers += @{ account = $account; name = $name; domain = [string]$record.Domain; full_name = [string]$record.FullName; sid = [string]$record.SID; is_local = $true; disabled = $false }');
  L.push('                }');
  L.push('            }');
  L.push('        }');
  L.push('        if ($loggedInUser -and -not ($localUsers | Where-Object { $_.account -ieq $loggedInUser })) {');
  L.push('            $loggedName = ($loggedInUser -split "\\\\")[-1]');
  L.push('            $loggedDomain = if ($loggedInUser -match "\\\\") { ($loggedInUser -split "\\\\", 2)[0] } else { "" }');
  L.push('            $localUsers += @{ account = $loggedInUser; name = $loggedName; domain = $loggedDomain; full_name = ""; sid = ""; is_local = ($loggedDomain -ieq $env:COMPUTERNAME); disabled = $false }');
  L.push('        }');
  L.push('        # Incluir todas as sessoes interativas, nao apenas a primeira conta encontrada');
  L.push('        foreach ($sessionAccount in @(Get-InteractiveUsers)) {');
  L.push('            if ($sessionAccount -and -not ($localUsers | Where-Object { $_.account -ieq $sessionAccount })) {');
  L.push('                $sessionName = ($sessionAccount -split "\\\\")[-1]');
  L.push('                $sessionDomain = if ($sessionAccount -match "\\\\") { ($sessionAccount -split "\\\\", 2)[0] } else { "" }');
  L.push('                $localUsers += @{ account = $sessionAccount; name = $sessionName; domain = $sessionDomain; full_name = ""; sid = ""; is_local = ($sessionDomain -ieq $env:COMPUTERNAME); disabled = $false }');
  L.push('            }');
  L.push('        }');
  L.push('        $localUsers = @($localUsers | Sort-Object account -Unique | Select-Object -First 100)');
  L.push('    } catch { $localUsers = @() }');
  L.push('    $manufacturer = $cs.Manufacturer');
  L.push('    $model = $cs.Model');
  L.push('    $bios = Get-CimInstance Win32_BIOS');
  L.push('    $serialNumber = $bios.SerialNumber');
  L.push('    $cpu = (Get-CimInstance Win32_Processor | Select-Object -First 1).Name');
  L.push('    $totalRAM = [math]::Round($cs.TotalPhysicalMemory / 1GB, 0)');
  L.push('    $ram = "$totalRAM GB"');
  L.push('    $cpuUsagePct = 0');
  L.push('    $memoryUsagePct = 0');
  L.push('    try {');
  L.push('        $cpuUsagePct = [math]::Round((Get-CimInstance Win32_Processor | Measure-Object -Property LoadPercentage -Average).Average, 0)');
  L.push('        $osMemory = Get-CimInstance Win32_OperatingSystem');
  L.push('        if ($osMemory.TotalVisibleMemorySize -gt 0) { $memoryUsagePct = [math]::Round((($osMemory.TotalVisibleMemorySize - $osMemory.FreePhysicalMemory) / $osMemory.TotalVisibleMemorySize) * 100, 0) }');
  L.push('    } catch { }');
  L.push('');
  L.push('    # Modulos de RAM');
  L.push('    $ramTypeMap = @{ 20="DDR"; 21="DDR2"; 24="DDR3"; 26="DDR4"; 34="DDR5" }');
  L.push('    $ramFormFactorMap = @{ 8="DIMM"; 12="SODIMM" }');
  L.push('    $ramModules = @()');
  L.push('    try {');
  L.push('        $memChips = Get-CimInstance Win32_PhysicalMemory');
  L.push('        foreach ($chip in $memChips) {');
  L.push('            $capGB = [math]::Round($chip.Capacity / 1GB, 0)');
  L.push('            $ramType = if ($ramTypeMap[$chip.SMBIOSMemoryType]) { $ramTypeMap[$chip.SMBIOSMemoryType] } else { "Desconhecido" }');
  L.push('            $ramFF = if ($ramFormFactorMap[$chip.FormFactor]) { $ramFormFactorMap[$chip.FormFactor] } else { "Desconhecido" }');
  L.push('            $ramModules += @{');
  L.push('                bank = ($chip.BankLabel + "-" + $chip.DeviceLocator); capacity_gb = $capGB;');
  L.push('                speed_mhz = $chip.ConfiguredClockSpeed; type = $ramType;');
  L.push('                manufacturer = $chip.Manufacturer; part_number = $chip.PartNumber;');
  L.push('                serial_number = $chip.SerialNumber; form_factor = $ramFF');
  L.push('            }');
  L.push('        }');
  L.push('    } catch { }');
  L.push('');
  L.push('    # Discos');
  L.push('    $diskInfo = @()');
  L.push('    $logicalDisks = Get-CimInstance Win32_LogicalDisk -Filter "DriveType=3"');
  L.push('    foreach ($ld in $logicalDisks) {');
  L.push('        $totalGB = [math]::Round($ld.Size / 1GB, 1)');
  L.push('        $freeGB = [math]::Round($ld.FreeSpace / 1GB, 1)');
  L.push('        $usedPct = 0');
  L.push('        if ($ld.Size -gt 0) { $usedPct = [math]::Round((($ld.Size - $ld.FreeSpace) / $ld.Size) * 100, 0) }');
  L.push('        $diskType = "HD"');
  L.push('        try {');
  L.push('            $partition = Get-Partition -DriveLetter $ld.DeviceID[0] -ErrorAction SilentlyContinue');
  L.push('            if ($partition) {');
  L.push('                $physicalDisk = Get-PhysicalDisk | Where-Object { $_.DeviceId -eq $partition.DiskNumber.ToString() } -ErrorAction SilentlyContinue');
  L.push('                if ($physicalDisk) {');
  L.push('                    if ($physicalDisk.BusType -eq "NVMe") { $diskType = "NVMe" }');
  L.push('                    elseif ($physicalDisk.MediaType -eq "SSD") { $diskType = "SSD" }');
  L.push('                }');
  L.push('            }');
  L.push('        } catch { }');
  L.push('        $diskInfo += @{');
  L.push('            name = $ld.DeviceID; label = $ld.VolumeName; type = $diskType;');
  L.push('            total_gb = $totalGB; free_gb = $freeGB; used_pct = $usedPct');
  L.push('        }');
  L.push('    }');
  L.push('    $disk = ($diskInfo | ForEach-Object { "$($_.name) $($_.total_gb)GB" }) -join " + "');
  L.push('');
  L.push('    # Geolocalizacao (IP publico)');
  L.push('    $geoInfo = @{ public_ip = ""; city = ""; region = ""; country = ""; lat = $null; lng = $null }');
  L.push('    try {');
  L.push('        $geoResponse = Invoke-RestMethod -Uri "http://ip-api.com/json/?fields=status,query,city,regionName,country,lat,lon" -Method GET -TimeoutSec 5');
  L.push('        if ($geoResponse -and $geoResponse.status -eq "success") {');
  L.push('            $geoInfo = @{');
  L.push('                public_ip = $geoResponse.query; city = $geoResponse.city;');
  L.push('                region = $geoResponse.regionName; country = $geoResponse.country;');
  L.push('                lat = $geoResponse.lat; lng = $geoResponse.lon');
  L.push('            }');
  L.push('        }');
  L.push('    } catch { }');
  L.push('');
  L.push('    # Deteccao de VM');
  L.push('    $isVm = $false');
  L.push('    $vmHypervisor = ""');
  L.push('    $manufLower = $manufacturer.ToLower()');
  L.push('    $modelLower = $model.ToLower()');
  L.push('    if ($modelLower -match "virtual" -or $modelLower -match "vmware" -or $modelLower -match "virtualbox" -or $modelLower -match "xen") {');
  L.push('        $isVm = $true');
  L.push('        if ($modelLower -match "vmware") { $vmHypervisor = "VMware" }');
  L.push('        elseif ($modelLower -match "virtualbox") { $vmHypervisor = "VirtualBox" }');
  L.push('        elseif ($modelLower -match "virtual machine") { $vmHypervisor = "Hyper-V" }');
  L.push('        elseif ($modelLower -match "xen") { $vmHypervisor = "Xen" }');
  L.push('        else { $vmHypervisor = "Desconhecido" }');
  L.push('    }');
  L.push('    if ($manufLower -match "vmware") { $isVm = $true; if (-not $vmHypervisor) { $vmHypervisor = "VMware" } }');
  L.push('    if ($manufLower -match "innotek") { $isVm = $true; if (-not $vmHypervisor) { $vmHypervisor = "VirtualBox" } }');
  L.push('    if ($manufLower -match "microsoft corporation" -and $modelLower -match "virtual") { $isVm = $true; if (-not $vmHypervisor) { $vmHypervisor = "Hyper-V" } }');
  L.push('    if ($manufLower -match "qemu") { $isVm = $true; if (-not $vmHypervisor) { $vmHypervisor = "QEMU/KVM" } }');
  L.push('    if ($manufLower -match "xen") { $isVm = $true; if (-not $vmHypervisor) { $vmHypervisor = "Xen" } }');
  L.push('');
  L.push('    # Software de virtualizacao');
  L.push('    $vmSoftware = @()');
  L.push('    $vmKeywords = @("vmware workstation", "vmware player", "vmware server", "vmware esxi", "virtualbox", "oracle vm", "hyper-v", "hyperv", "qemu", "proxmox", "parallels", "virtual machine manager", "vmware vcenter")');
  L.push('    foreach ($prog in $installedPrograms) {');
  L.push('        if ($prog.name) {');
  L.push('            $progNameLower = $prog.name.ToLower()');
  L.push('            foreach ($kw in $vmKeywords) {');
  L.push('                if ($progNameLower -match $kw) {');
  L.push('                    if ($vmSoftware -notcontains $prog.name) { $vmSoftware += $prog.name }');
  L.push('                    break');
  L.push('                }');
  L.push('            }');
  L.push('        }');
  L.push('    }');
  L.push('    try {');
  L.push('        $hvFeature = Get-WindowsOptionalFeature -Online -FeatureName Microsoft-Hyper-V-All -ErrorAction SilentlyContinue');
  L.push('        if ($hvFeature -and $hvFeature.State -eq "Enabled") {');
  L.push('            if ($vmSoftware -notcontains "Hyper-V (Recurso Windows)") { $vmSoftware += "Hyper-V (Recurso Windows)" }');
  L.push('        }');
  L.push('    } catch { }');
  L.push('');
  L.push('    return @{');
  L.push(`        client_id          = $CLIENT_ID`);
  L.push('        hostname           = $hostname');
  L.push('        asset_type         = $assetType');
  L.push('        operating_system   = $operatingSystem');
  L.push('        ip_local           = $ipLocal');
  L.push('        network_adapters   = $networkAdaptersList');
  L.push('        installed_programs = $installedPrograms');
  L.push('        logged_in_user     = $loggedInUser');
  L.push('        local_users        = $localUsers');
  L.push('        manufacturer       = $manufacturer');
  L.push('        model              = $model');
  L.push('        serial_number      = $serialNumber');
  L.push('        cpu                = $cpu');
  L.push('        cpu_usage_pct      = $cpuUsagePct');
  L.push('        ram                = $ram');
  L.push('        memory_usage_pct   = $memoryUsagePct');
  L.push('        performance_collected_at = (Get-Date).ToString("yyyy-MM-ddTHH:mm:ssZ")');
  L.push('        disk               = $disk');
  L.push('        disks              = $diskInfo');
  L.push('        ram_modules        = $ramModules');
  L.push(`        agent_version      = $AGENT_VERSION`);
  L.push('        collected_at       = (Get-Date).ToString("yyyy-MM-ddTHH:mm:ssZ")');
  L.push('        public_ip          = $geoInfo.public_ip');
  L.push('        geo_city           = $geoInfo.city');
  L.push('        geo_region         = $geoInfo.region');
  L.push('        geo_country        = $geoInfo.country');
  L.push('        geo_lat            = $geoInfo.lat');
  L.push('        geo_lng            = $geoInfo.lng');
  L.push('        is_virtual_machine = $isVm');
  L.push('        vm_hypervisor      = $vmHypervisor');
  L.push('        virtualization_software = $vmSoftware');
  L.push('    }');
  L.push('}');
  L.push('');

  // ============================================================
  // FUNCAO: Send-Inventory
  // ============================================================
  L.push('# ============================================================');
  L.push('# FUNCAO: Enviar inventario para a API');
  L.push('# ============================================================');
  L.push('function Send-Inventory {');
  L.push('    param($AssetData)');
  L.push('    $json = $AssetData | ConvertTo-Json -Depth 5');
  L.push('    try {');
  L.push('        # PowerShell 5.1 codifica strings como Windows-1252 por padrao; enviar bytes UTF-8 evita corromper acentos');
  L.push('        $jsonBytes = [System.Text.Encoding]::UTF8.GetBytes($json)');
  L.push(`        $response = Invoke-RestMethod -Uri $URL_REGISTER -Method POST -ContentType "application/json; charset=utf-8" -Body $jsonBytes -Headers @{ "x-agent-secret" = $AGENT_SECRET } -TimeoutSec 60`);
  L.push('        return $response');
  L.push('    } catch {');
  L.push('        return $null');
  L.push('    }');
  L.push('}');
  L.push('');

  // ============================================================
  // FUNCAO: Get-LoggedInUser
  // ============================================================
  L.push('# ============================================================');
  L.push('# FUNCAO: Obter usuario logado (robusto para SYSTEM context)');
  L.push('# ============================================================');
  L.push('function Get-LoggedInUser {');
  L.push('    # Metodo 1: Win32_ComputerSystem (funciona em modo interativo)');
  L.push('    $user = (Get-CimInstance Win32_ComputerSystem).UserName');
  L.push('    if ($user) { return $user }');
  L.push('    # Metodo 2: explorer.exe via Get-Process -IncludeUserName (robusto para SYSTEM)');
  L.push('    try {');
  L.push('        $explorerProc = Get-Process -Name explorer -IncludeUserName -ErrorAction SilentlyContinue | Select-Object -First 1');
  L.push('        if ($explorerProc -and $explorerProc.UserName) { return $explorerProc.UserName }');
  L.push('    } catch { }');
  L.push('    # Metodo 3: explorer.exe via CIM GetOwner');
  L.push('    try {');
  L.push('        $explorer = Get-CimInstance Win32_Process -Filter "Name=\'explorer.exe\'" | Select-Object -First 1');
  L.push('        if ($explorer) {');
  L.push('            $owner = Invoke-CimMethod -InputObject $explorer -MethodName GetOwner');
  L.push('            if ($owner -and $owner.User) { return "$($owner.Domain)\\$($owner.User)" }');
  L.push('        }');
  L.push('    } catch { }');
  L.push('    # Metodo 4: quser (funciona em Terminal Services / RDP)');
  L.push('    try {');
  L.push('        $quserOut = quser 2>$null');
  L.push('        if ($quserOut) {');
  L.push('            $lines = $quserOut | Select-Object -Skip 1');
  L.push('            $activeLine = $lines | Where-Object { $_ -match "Ativo|Active" } | Select-Object -First 1');
  L.push('            if ($activeLine) {');
  L.push('                $parts = $activeLine -split \'\\s+\' | Where-Object { $_ }');
  L.push('                if ($parts[1]) { return $parts[1] }');
  L.push('            }');
  L.push('            $firstLine = $lines | Select-Object -First 1');
  L.push('            if ($firstLine) {');
  L.push('                $parts = $firstLine -split \'\\s+\' | Where-Object { $_ }');
  L.push('                if ($parts[1]) { return $parts[1] }');
  L.push('            }');
  L.push('        }');
  L.push('    } catch { }');
  L.push('    # Metodo 5: tasklist filtrando explorer.exe com usuario');
  L.push('    try {');
  L.push('        $taskOut = tasklist /v /fi "imagename eq explorer.exe" /fo csv 2>$null | ConvertFrom-Csv');
  L.push('        if ($taskOut) {');
  L.push('            $explorerTask = $taskOut | Where-Object { $_."User Name" -and $_."User Name" -ne "N/A" -and $_."User Name" -ne "" } | Select-Object -First 1');
  L.push('            if ($explorerTask -and $explorerTask."User Name") { return $explorerTask."User Name" }');
  L.push('        }');
  L.push('    } catch { }');
  L.push('    return $null');
  L.push('}');
  L.push('');
  L.push('function Get-InteractiveSessionRecords {');
  L.push('    $records = @()');
  L.push('    try {');
  L.push('        $rows = @(& "$env:SystemRoot\\System32\\quser.exe" 2>$null | Select-Object -Skip 1)');
  L.push('        foreach ($row in $rows) {');
  L.push('            $clean = ([string]$row).Trim().TrimStart(">")');
  L.push('            if (-not $clean) { continue }');
  L.push('            $parts = @($clean -split "\\s+" | Where-Object { $_ })');
  L.push('            if ($parts.Count -lt 2) { continue }');
  L.push('            $sessionId = $null');
  L.push('            for ($index = 1; $index -lt $parts.Count; $index++) {');
  L.push('                if ($parts[$index] -match "^\\d+$") { $sessionId = [int]$parts[$index]; break }');
  L.push('            }');
  L.push('            if ($null -ne $sessionId) { $records += @{ username = [string]$parts[0]; session_id = $sessionId } }');
  L.push('        }');
  L.push('    } catch { }');
  L.push('    return @($records)');
  L.push('}');
  L.push('');
  L.push('function Get-InteractiveUsers {');
  L.push('    $users = @()');
  L.push('    foreach ($session in @(Get-InteractiveSessionRecords)) { if ($session.username) { $users += [string]$session.username } }');
  L.push('    $fallbackUser = Get-LoggedInUser');
  L.push('    if ($fallbackUser) { $users += $fallbackUser }');
  L.push('    return @($users | Where-Object { $_ } | ForEach-Object { ([string]$_).Trim() } | Sort-Object -Unique)');
  L.push('}');
  L.push('');
  L.push('function Disconnect-InteractiveAccount {');
  L.push('    param([string]$Account)');
  L.push('    $targetUser = (([string]$Account -split "\\\\")[-1] -split "@")[0]');
  L.push('    if (-not $targetUser) { return $false }');
  L.push('    foreach ($session in @(Get-InteractiveSessionRecords)) {');
  L.push('        if ($session.username -and ([string]$session.username -ieq $targetUser)) {');
  L.push('            & "$env:SystemRoot\\System32\\tsdiscon.exe" ([int]$session.session_id) 2>$null');
  L.push('            if ($LASTEXITCODE -eq 0) { return $true }');
  L.push('        }');
  L.push('    }');
  L.push('    return $false');
  L.push('}');
  L.push('');
  L.push('# ============================================================');
  L.push('# FUNCAO: Exibir popup de chat na sessao do usuario');
  L.push('# ============================================================');
  L.push(`function Show-ChatPopup {`);
  L.push(`    param([string]$MessageId, [string]$Content, [string]$AuthorName)`);
  L.push(`    try {`);
  L.push(`        if (-not (Test-Path $INSTALL_DIR)) { New-Item -ItemType Directory -Path $INSTALL_DIR -Force | Out-Null }`);
  L.push(`        $popupDir = Join-Path $INSTALL_DIR "chat-popups"`);
  L.push(`        if (-not (Test-Path $popupDir)) { New-Item -ItemType Directory -Path $popupDir -Force | Out-Null }`);
  L.push(`        $safeId = [Guid]::NewGuid().ToString("N").Substring(0,8)`);
  L.push(`        $popupScript = Join-Path $popupDir ("popup_" + $safeId + ".ps1")`);
  L.push(`        $popupVbs = [System.IO.Path]::ChangeExtension($popupScript, ".vbs")`);
  L.push(`        $safeContent = $Content -replace "'", "''"`);
  L.push(`        $safeAuthor = $AuthorName -replace "'", "''"`);
  L.push(`        $popupCode = @'`);
  L.push(`Add-Type -AssemblyName System.Windows.Forms`);
  L.push(`Add-Type -AssemblyName System.Drawing`);
  L.push(`[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12`);
  L.push(`$notify = New-Object System.Windows.Forms.NotifyIcon`);
  L.push(`$notify.Icon = [System.Drawing.SystemIcons]::Information`);
  L.push(`$notify.Visible = $true`);
  L.push(`$notify.BalloonTipTitle = "TEC.IN MSP - Mensagem"`);
  L.push(`$notify.BalloonTipText = 'De: __AUTHOR__' + [char]13 + [char]10 + '__CONTENT__'`);
  L.push(`$notify.ShowBalloonTip(15000)`);
  L.push(`Start-Sleep -Seconds 16`);
  L.push(`$notify.Dispose()`);
  L.push(`'@`);
  L.push(`        $popupCode = $popupCode.Replace("__CONTENT__", $safeContent).Replace("__AUTHOR__", $safeAuthor)`);
  L.push(`        Set-Content -Path $popupScript -Value $popupCode -Force -Encoding UTF8`);
  L.push(`        Create-VbsLauncher -Ps1Path $popupScript -VbsPath $popupVbs`);
  L.push(`        Start-ProcessInUserSession -Ps1Path $popupScript | Out-Null`);
  L.push(`        return $true`);
  L.push(`    } catch { return $false }`);
  L.push(`}`);
  L.push('');

  // ============================================================
  // FUNCAO: Install-AnyDesk
  // ============================================================
  L.push('# ============================================================');
  L.push('# FUNCAO: Instalar e configurar AnyDesk (acesso remoto)');
  L.push('# ============================================================');
  L.push('function Install-AnyDesk {');
  L.push('    $anydeskPath = "${env:ProgramFiles(x86)}\\AnyDesk\\AnyDesk.exe"');
  L.push('    if (-not (Test-Path $anydeskPath)) { $anydeskPath = "${env:ProgramFiles}\\AnyDesk\\AnyDesk.exe" }');
  L.push('    $needInstall = $true');
  L.push('    if (Test-Path $anydeskPath) { $needInstall = $false }');
  L.push('    if ($needInstall) {');
  L.push('        Write-Host "   Baixando AnyDesk..." -ForegroundColor Yellow');
  L.push('        try {');
  L.push('            $downloadUrl = "https://download.anydesk.com/AnyDesk.exe"');
  L.push('            $installerPath = "$env:TEMP\\anydesk-setup.exe"');
  L.push('            $downloaded = $false');
  L.push('            try { Invoke-WebRequest -Uri $downloadUrl -OutFile $installerPath -UseBasicParsing -TimeoutSec 180 -MaximumRedirection 10; $downloaded = $true } catch { }');
  L.push('            if (-not $downloaded) {');
  L.push('                try { Start-BitsTransfer -Source $downloadUrl -Destination $installerPath -Priority Foreground; $downloaded = $true } catch { }');
  L.push('            }');
  L.push('            if (-not $downloaded) {');
  L.push('                try { $wc = New-Object System.Net.WebClient; $wc.DownloadFile($downloadUrl, $installerPath); $downloaded = $true } catch { }');
  L.push('            }');
  L.push('            if (-not $downloaded) { throw "Falha no download" }');
  L.push('            Start-Process -FilePath $installerPath -ArgumentList "--install `"${env:ProgramFiles(x86)}\\AnyDesk`" --start-with-win --silent" -Wait -PassThru -WindowStyle Hidden | Out-Null');
  L.push('            Start-Sleep -Seconds 8');
  L.push('            Remove-Item $installerPath -Force -ErrorAction SilentlyContinue');
  L.push('        } catch {');
  L.push('            return @{ id = ""; password = "" }');
  L.push('        }');
  L.push('    }');
  L.push('    $anydeskPath = "${env:ProgramFiles(x86)}\\AnyDesk\\AnyDesk.exe"');
  L.push('    if (-not (Test-Path $anydeskPath)) { $anydeskPath = "${env:ProgramFiles}\\AnyDesk\\AnyDesk.exe" }');
  L.push('    if (-not (Test-Path $anydeskPath)) { return @{ id = ""; password = "" } }');
  L.push('    $svc = Get-Service -Name "AnyDeskService" -ErrorAction SilentlyContinue');
  L.push('    if ($svc -and $svc.Status -ne "Running") { Start-Service -Name "AnyDeskService" -ErrorAction SilentlyContinue; Start-Sleep -Seconds 5 }');
  L.push('    Start-Process -FilePath $anydeskPath -WindowStyle Hidden -ErrorAction SilentlyContinue');
  L.push('    Start-Sleep -Seconds 5');
  L.push('    $password = -join ((48..57) + (65..90) + (97..122) | Get-Random -Count 8 | ForEach-Object { [char]$_ })');
  L.push('    try {');
  L.push('        $setPwdBatch = "@echo off`r`necho " + $password + " | `"" + $anydeskPath + "`" --set-password 2>nul"');
  L.push('        $setPwdPath = "$env:TEMP\\anydesk_setpwd.bat"');
  L.push('        Set-Content -Path $setPwdPath -Value $setPwdBatch -Force -Encoding ASCII');
  L.push('        Start-Process -FilePath "cmd.exe" -ArgumentList "/c `"$setPwdPath`"" -Wait -WindowStyle Hidden -ErrorAction SilentlyContinue');
  L.push('        Start-Sleep -Seconds 3');
  L.push('        Remove-Item $setPwdPath -Force -ErrorAction SilentlyContinue');
  L.push('    } catch { }');
  L.push('    $anydeskId = ""');
  L.push('    $configPaths = @(');
  L.push('        "$env:ProgramData\\AnyDesk\\system.conf",');
  L.push('        "$env:LOCALAPPDATA\\AnyDesk\\system.conf",');
  L.push('        "$env:APPDATA\\AnyDesk\\system.conf"');
  L.push('    )');
  L.push('    for ($i = 0; $i -lt 10; $i++) {');
  L.push('        foreach ($cfgPath in $configPaths) {');
  L.push('            if (Test-Path $cfgPath) {');
  L.push('                $cfgContent = Get-Content $cfgPath -ErrorAction SilentlyContinue');
  L.push('                $idLine = $cfgContent | Where-Object { $_ -match "^ad\\.anynet\\.id\\s*=" } | Select-Object -First 1');
  L.push('                if ($idLine) {');
  L.push('                    $match = [regex]::Match($idLine, "(\\d{6,})")');
  L.push('                    if ($match.Success) { $anydeskId = $match.Groups[1].Value; break }');
  L.push('                }');
  L.push('            }');
  L.push('        }');
  L.push('        if ($anydeskId) { break }');
  L.push('        $tempOut = "$env:TEMP\\anydesk_id_out.txt"');
  L.push('        Remove-Item $tempOut -Force -ErrorAction SilentlyContinue');
  L.push('        & cmd.exe /c "`"$anydeskPath`" --get-id > `"$tempOut`" 2>nul"');
  L.push('        Start-Sleep -Seconds 2');
  L.push('        if (Test-Path $tempOut) {');
  L.push('            $idContent = (Get-Content $tempOut -Raw -ErrorAction SilentlyContinue)');
  L.push('            Remove-Item $tempOut -Force -ErrorAction SilentlyContinue');
  L.push('            if ($idContent) {');
  L.push('                $match = [regex]::Match($idContent, "(\\d{6,})")');
  L.push('                if ($match.Success) { $anydeskId = $match.Groups[1].Value; break }');
  L.push('            }');
  L.push('        }');
  L.push('        Start-Sleep -Seconds 3');
  L.push('    }');
  L.push('    return @{ id = $anydeskId; password = $password }');
  L.push('}');
  L.push('');

  // ============================================================
  // FUNCAO: Uninstall-Program
  // ============================================================
  L.push('# ============================================================');
  L.push('# FUNCAO: Desinstalar programa silenciosamente');
  L.push('# ============================================================');
  L.push('function Uninstall-Program {');
  L.push('    param([string]$ProgramName)');
  L.push('    $uninstallKeys = @(');
  L.push('        "HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*",');
  L.push('        "HKLM:\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*",');
  L.push('        "HKCU:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*"');
  L.push('    )');
  L.push('    $allApps = @()');
  L.push('    foreach ($key in $uninstallKeys) { $allApps += @(Get-ItemProperty $key -ErrorAction SilentlyContinue) }');
  L.push('    $app = $allApps | Where-Object { $_.DisplayName -and $_.DisplayName.Trim() -ieq $ProgramName.Trim() } | Select-Object -First 1');
  L.push('    if (-not $app) {');
  L.push('        $matches = @($allApps | Where-Object { $_.DisplayName -and $_.DisplayName -like "*$ProgramName*" })');
  L.push('        if ($matches.Count -eq 1) { $app = $matches[0] }');
  L.push('    }');
  L.push('    if (-not $app) { return @{ name = $ProgramName; success = $false; message = "Programa nao encontrado no registro" } }');
  L.push('    $uninstallCmd = $app.QuietUninstallString');
  L.push('    if (-not $uninstallCmd -and $app.PSChildName -match "^\\{.*\\}$") {');
  L.push('        $uninstallCmd = "msiexec.exe /x $($app.PSChildName) /qn /norestart"');
  L.push('    } elseif (-not $uninstallCmd -and $app.UninstallString -match "(?i)msiexec(\\.exe)?") {');
  L.push('        $productCode = [regex]::Match($app.UninstallString, "\\{[0-9A-Fa-f-]+\\}").Value');
  L.push('        if ($productCode) { $uninstallCmd = "msiexec.exe /x $productCode /qn /norestart" }');
  L.push('    } elseif (-not $uninstallCmd -and $app.UninstallString) {');
  L.push('        $uninstallCmd = $app.UninstallString + " /S /silent /quiet /norestart"');
  L.push('    }');
  L.push('    if (-not $uninstallCmd) { return @{ name = $ProgramName; success = $false; message = "Comando de desinstalacao indisponivel" } }');
  L.push('    try {');
  L.push('        $process = Start-Process cmd.exe -ArgumentList "/d /s /c `"$uninstallCmd`"" -PassThru -WindowStyle Hidden');
  L.push('        if (-not $process.WaitForExit(120000)) { try { $process.Kill() } catch { }; return @{ name = $ProgramName; success = $false; message = "Tempo limite de 2 minutos excedido na desinstalacao" } }');
  L.push('        $process.Refresh()');
  L.push('        $ok = $process.ExitCode -in @(0, 1605, 1614, 1641, 3010)');
  L.push('        return @{ name = $ProgramName; success = $ok; exit_code = $process.ExitCode; message = $(if ($ok) { "Desinstalado" } else { "Falha, codigo $($process.ExitCode)" }) }');
  L.push('    } catch { return @{ name = $ProgramName; success = $false; message = $_.Exception.Message } }');
  L.push('}');
  L.push('');

  // ============================================================
  // FUNCOES: S3 Upload/Download (AWS Signature V4)
  // ============================================================
  L.push('# ============================================================');
  L.push('# FUNCAO: Upload para S3 (AWS Signature V4)');
  L.push('# ============================================================');
  L.push('function Invoke-S3Upload {');
  L.push('    param([string]$FilePath, [string]$Endpoint, [string]$Region, [string]$Bucket, [string]$AccessKey, [string]$SecretKey, [string]$ObjectKey)');
  L.push('    for ($attempt = 1; $attempt -le 3; $attempt++) {');
  L.push('    $service = "s3"');
  L.push('    $regionVal = if ($Region) { $Region } else { "us-east-1" }');
  L.push('    $epHost = $Endpoint -replace "^https?://", "" -replace "/.*$", ""');
  L.push('    $now = [DateTime]::UtcNow');
  L.push('    $amzDate = $now.ToString("yyyyMMddTHHmmssZ")');
  L.push('    $dateStamp = $now.ToString("yyyyMMdd")');
  L.push('    $sha = [System.Security.Cryptography.SHA256]::Create()');
  L.push('    $payloadHash = (Get-FileHash -Path $FilePath -Algorithm SHA256).Hash.ToLowerInvariant()');
  L.push('    $canonicalUri = "/$Bucket/$ObjectKey"');
  L.push('    $canonicalHeaders = "host:$epHost`nx-amz-content-sha256:$payloadHash`nx-amz-date:$amzDate`n"');
  L.push('    $signedHeaders = "host;x-amz-content-sha256;x-amz-date"');
  L.push('    $canonicalRequest = "PUT`n$canonicalUri`n`n$canonicalHeaders`n$signedHeaders`n$payloadHash"');
  L.push('    $crHash = -join ($sha.ComputeHash([System.Text.Encoding]::UTF8.GetBytes($canonicalRequest)) | ForEach-Object { $_.ToString("x2") })');
  L.push('    $scope = "$dateStamp/$regionVal/$service/aws4_request"');
  L.push('    $stringToSign = "AWS4-HMAC-SHA256`n$amzDate`n$scope`n$crHash"');
  L.push('    $hmac = New-Object System.Security.Cryptography.HMACSHA256');
  L.push('    $hmac.Key = [System.Text.Encoding]::UTF8.GetBytes("AWS4" + $SecretKey)');
  L.push('    $kDate = $hmac.ComputeHash([System.Text.Encoding]::UTF8.GetBytes($dateStamp))');
  L.push('    $hmac.Key = $kDate');
  L.push('    $kRegion = $hmac.ComputeHash([System.Text.Encoding]::UTF8.GetBytes($regionVal))');
  L.push('    $hmac.Key = $kRegion');
  L.push('    $kService = $hmac.ComputeHash([System.Text.Encoding]::UTF8.GetBytes($service))');
  L.push('    $hmac.Key = $kService');
  L.push('    $kSigning = $hmac.ComputeHash([System.Text.Encoding]::UTF8.GetBytes("aws4_request"))');
  L.push('    $hmac.Key = $kSigning');
  L.push('    $signature = -join ($hmac.ComputeHash([System.Text.Encoding]::UTF8.GetBytes($stringToSign)) | ForEach-Object { $_.ToString("x2") })');
  L.push('    $authHeader = "AWS4-HMAC-SHA256 Credential=$AccessKey/$scope, SignedHeaders=$signedHeaders, Signature=$signature"');
  L.push('    $uploadUrl = "https://$epHost/$Bucket/$ObjectKey"');
  L.push('    $headers = @{ Authorization = $authHeader; "x-amz-content-sha256" = $payloadHash; "x-amz-date" = $amzDate }');
  L.push('    # Stream the archive without WebRequest buffering or Expect: 100-continue.');
  L.push('    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12');
  L.push('        $request = $null; $inputStream = $null; $outputStream = $null; $response = $null');
  L.push('        try {');
  L.push('            $request = [Net.HttpWebRequest]::Create($uploadUrl)');
  L.push('            $request.Method = "PUT"; $request.ContentType = "application/octet-stream"');
  L.push('            $request.ContentLength = (Get-Item -LiteralPath $FilePath).Length');
  L.push('            $request.AllowWriteStreamBuffering = $false; $request.SendChunked = $false');
  L.push('            $request.KeepAlive = $false; $request.ServicePoint.Expect100Continue = $false');
  L.push('            $request.Timeout = 86400000; $request.ReadWriteTimeout = 300000');
  L.push('            foreach ($name in $headers.Keys) { $request.Headers[$name] = $headers[$name] }');
  L.push('            $inputStream = [IO.File]::OpenRead($FilePath)');
  L.push('            $outputStream = $request.GetRequestStream()');
  L.push('            Copy-BackupStream -InputStream $inputStream -OutputStream $outputStream -Phase "uploading" -Name (Split-Path $FilePath -Leaf) -Total $inputStream.Length');
  L.push('            $outputStream.Dispose(); $outputStream = $null');
  L.push('            Send-BackupProgress -Phase "finalizing"');
  L.push('            $response = $request.GetResponse()');
  L.push('            return ([int]$response.StatusCode -ge 200 -and [int]$response.StatusCode -lt 300)');
  L.push('        } catch {');
  L.push('            $failure = $_.Exception.GetBaseException(); $cause = $failure.Message');
  L.push('            $httpStatus = 0; if ($failure.Response) { $response = $failure.Response; $httpStatus = [int]$response.StatusCode }');
  L.push('            $retryable = ($httpStatus -eq 0 -or $httpStatus -eq 408 -or $httpStatus -eq 429 -or $httpStatus -ge 500)');
  L.push('            if ($attempt -ge 3 -or -not $retryable) { throw "Falha ao enviar backup ao storage (HTTP $httpStatus, tentativa $attempt): $cause" }');
  L.push('        } finally {');
  L.push('            if ($outputStream) { $outputStream.Dispose() }; if ($inputStream) { $inputStream.Dispose() }');
  L.push('            if ($response) { $response.Dispose() }; if ($request) { $request.Abort() }');
  L.push('        }');
  L.push('        Start-Sleep -Seconds ($attempt * 5)');
  L.push('    }');
  L.push('}');
  L.push('');

  L.push('# ============================================================');
  L.push('# FUNCAO: Download de S3 (AWS Signature V4 - GET)');
  L.push('# ============================================================');
  L.push('function Invoke-S3Download {');
  L.push('    param([string]$Endpoint, [string]$Region, [string]$Bucket, [string]$AccessKey, [string]$SecretKey, [string]$ObjectKey, [string]$OutFile)');
  L.push('    $service = "s3"');
  L.push('    $regionVal = if ($Region) { $Region } else { "us-east-1" }');
  L.push('    $epHost = $Endpoint -replace "^https?://", "" -replace "/.*$", ""');
  L.push('    $now = [DateTime]::UtcNow');
  L.push('    $amzDate = $now.ToString("yyyyMMddTHHmmssZ")');
  L.push('    $dateStamp = $now.ToString("yyyyMMdd")');
  L.push('    $payloadHash = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"');
  L.push('    $canonicalUri = "/$Bucket/$ObjectKey"');
  L.push('    $canonicalHeaders = "host:$epHost`nx-amz-content-sha256:$payloadHash`nx-amz-date:$amzDate`n"');
  L.push('    $signedHeaders = "host;x-amz-content-sha256;x-amz-date"');
  L.push('    $canonicalRequest = "GET`n$canonicalUri`n`n$canonicalHeaders`n$signedHeaders`n$payloadHash"');
  L.push('    $sha = [System.Security.Cryptography.SHA256]::Create()');
  L.push('    $crHash = -join ($sha.ComputeHash([System.Text.Encoding]::UTF8.GetBytes($canonicalRequest)) | ForEach-Object { $_.ToString("x2") })');
  L.push('    $scope = "$dateStamp/$regionVal/$service/aws4_request"');
  L.push('    $stringToSign = "AWS4-HMAC-SHA256`n$amzDate`n$scope`n$crHash"');
  L.push('    $hmac = New-Object System.Security.Cryptography.HMACSHA256');
  L.push('    $hmac.Key = [System.Text.Encoding]::UTF8.GetBytes("AWS4" + $SecretKey)');
  L.push('    $kDate = $hmac.ComputeHash([System.Text.Encoding]::UTF8.GetBytes($dateStamp))');
  L.push('    $hmac.Key = $kDate');
  L.push('    $kRegion = $hmac.ComputeHash([System.Text.Encoding]::UTF8.GetBytes($regionVal))');
  L.push('    $hmac.Key = $kRegion');
  L.push('    $kService = $hmac.ComputeHash([System.Text.Encoding]::UTF8.GetBytes($service))');
  L.push('    $hmac.Key = $kService');
  L.push('    $kSigning = $hmac.ComputeHash([System.Text.Encoding]::UTF8.GetBytes("aws4_request"))');
  L.push('    $hmac.Key = $kSigning');
  L.push('    $signature = -join ($hmac.ComputeHash([System.Text.Encoding]::UTF8.GetBytes($stringToSign)) | ForEach-Object { $_.ToString("x2") })');
  L.push('    $authHeader = "AWS4-HMAC-SHA256 Credential=$AccessKey/$scope, SignedHeaders=$signedHeaders, Signature=$signature"');
  L.push('    $downloadUrl = "https://$epHost/$Bucket/$ObjectKey"');
  L.push('    $headers = @{ Authorization = $authHeader; "x-amz-content-sha256" = $payloadHash; "x-amz-date" = $amzDate }');
  L.push('    Invoke-WebRequest -Uri $downloadUrl -Method GET -Headers $headers -OutFile $OutFile -TimeoutSec 600 -UseBasicParsing');
  L.push('    return (Test-Path $OutFile)');
  L.push('}');
  L.push('');

  // ============================================================
  // FUNCOES: Database Dump, Local/SMB/Cloud Uploads
  // ============================================================
  L.push('# ============================================================');
  L.push('# FUNCAO: Dump de banco de dados');
  L.push('# ============================================================');
  L.push('function Invoke-DatabaseDump {');
  L.push('    param([string]$DbType, [string]$ConnStr, [string]$OutDir)');
  L.push('    if (-not $DbType -or -not $ConnStr) { return $null }');
  L.push('    $dumpFile = $null');
  L.push('    try {');
  L.push('        switch ($DbType) {');
  L.push('            "sqlserver" {');
  L.push('                $dumpFile = Join-Path $OutDir "database_backup.bak"');
  L.push('                $sqlcmd = Get-Command sqlcmd -ErrorAction SilentlyContinue');
  L.push('                if ($sqlcmd) {');
  L.push('                    $dbName = ""');
  L.push('                    if ($ConnStr -match "Database=([^;]+)") { $dbName = $matches[1] }');
  L.push('                    $query = "BACKUP DATABASE [$dbName] TO DISK=\'$dumpFile\' WITH FORMAT, COMPRESSION, STATS=10"');
  L.push('                    & sqlcmd -S $ConnStr -Q $query -b 2>$null');
  L.push('                }');
  L.push('            }');
  L.push('            "mysql" {');
  L.push('                $dumpFile = Join-Path $OutDir "database_dump.sql"');
  L.push('                $mysqldump = Get-Command mysqldump -ErrorAction SilentlyContinue');
  L.push('                if ($mysqldump) {');
  L.push('                    $argList = $ConnStr -split \' \'');
  L.push('                    & mysqldump @argList -r $dumpFile 2>$null');
  L.push('                }');
  L.push('            }');
  L.push('            "postgresql" {');
  L.push('                $dumpFile = Join-Path $OutDir "database_dump.sql"');
  L.push('                $pgdump = Get-Command pg_dump -ErrorAction SilentlyContinue');
  L.push('                if ($pgdump) {');
  L.push('                    $env:PGPASSWORD = ($ConnStr -replace ".*password=([^ ]+).*", \'$1\')');
  L.push('                    & pg_dump $ConnStr -f $dumpFile 2>$null');
  L.push('                    Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue');
  L.push('                }');
  L.push('            }');
  L.push('        }');
  L.push('    } catch { }');
  L.push('    if ($dumpFile -and (Test-Path $dumpFile)) { return $dumpFile }');
  L.push('    return $null');
  L.push('}');
  L.push('');

  L.push('# ============================================================');
  L.push('# FUNCAO: Upload local / SMB / OneDrive / GDrive / Dropbox');
  L.push('# ============================================================');
  L.push('function Invoke-LocalBackup {');
  L.push('    param([string]$BackupFile, [string]$LocalPath, [string]$Subfolder)');
  L.push('    $destDir = $LocalPath');
  L.push('    if ($Subfolder) { $destDir = Join-Path $LocalPath $Subfolder }');
  L.push('    if (-not (Test-Path $destDir)) { New-Item -ItemType Directory -Path $destDir -Force | Out-Null }');
  L.push('    $destName = Join-Path $destDir (Split-Path $BackupFile -Leaf)');
  L.push('    Copy-Item -Path $BackupFile -Destination $destName -Force');
  L.push('    return (Test-Path $destName)');
  L.push('}');
  L.push('');
  L.push('function Invoke-SmbUpload {');
  L.push('    param([string]$BackupFile, [string]$SmbPath, [string]$Username, [string]$Password, [string]$Subfolder)');
  L.push('    $tempDrive = ((Get-Random -Maximum 25) + 65 | ForEach-Object { [char]$_ }) + ":"');
  L.push('    $netArgs = @("use", $tempDrive, "`"$SmbPath`"")');
  L.push('    if ($Username -and $Password) { $netArgs += "/user:$Username"; $netArgs += $Password }');
  L.push('    & cmd /c ($netArgs -join " ") 2>$null');
  L.push('    Start-Sleep -Seconds 2');
  L.push('    $destDir = $tempDrive');
  L.push('    if ($Subfolder) { $destDir = "$tempDrive\\$($Subfolder -replace \'/\',\'\\\')" }');
  L.push('    if (-not (Test-Path $destDir)) { New-Item -ItemType Directory -Path $destDir -Force | Out-Null }');
  L.push('    $destName = Join-Path $destDir (Split-Path $BackupFile -Leaf)');
  L.push('    Copy-Item -Path $BackupFile -Destination $destName -Force');
  L.push('    & cmd /c "net use $tempDrive /delete /y" 2>$null');
  L.push('    return (Test-Path $destName)');
  L.push('}');
  L.push('');
  L.push('function Invoke-OneDriveUpload {');
  L.push('    param([string]$BackupFile, [string]$AccessToken, [string]$FolderPath)');
  L.push('    $fileName = Split-Path $BackupFile -Leaf');
  L.push('    $uploadPath = if ($FolderPath) { "/$FolderPath/$fileName" } else { "/$fileName" }');
  L.push('    $uploadPath = $uploadPath -replace "\\\\", "/"');
  L.push('    $url = "https://graph.microsoft.com/v1.0/me/drive/root:${uploadPath}:/content"');
  L.push('    $fileBytes = [System.IO.File]::ReadAllBytes($BackupFile)');
  L.push('    $resp = Invoke-WebRequest -Uri $url -Method PUT -Headers @{ Authorization = "Bearer $AccessToken" } -Body $fileBytes -ContentType "application/octet-stream" -TimeoutSec 600 -UseBasicParsing');
  L.push('    return ($resp.StatusCode -ge 200 -and $resp.StatusCode -lt 300)');
  L.push('}');
  L.push('');
  L.push('function Invoke-GDriveUpload {');
  L.push('    param([string]$BackupFile, [string]$AccessToken, [string]$FolderPath)');
  L.push('    $fileName = Split-Path $BackupFile -Leaf');
  L.push('    $fileBytes = [System.IO.File]::ReadAllBytes($BackupFile)');
  L.push('    $boundary = "tecin_" + [Guid]::NewGuid().ToString("N")');
  L.push('    $metadata = @{ name = $fileName } | ConvertTo-Json -Compress');
  L.push('    $ms = New-Object System.IO.MemoryStream');
  L.push('    $part1 = "--$boundary`r`nContent-Type: application/json; charset=UTF-8`r`n`r`n$metadata`r`n--$boundary`r`nContent-Type: application/octet-stream`r`n`r`n"');
  L.push('    $part1Bytes = [System.Text.Encoding]::UTF8.GetBytes($part1)');
  L.push('    $ms.Write($part1Bytes, 0, $part1Bytes.Length)');
  L.push('    $ms.Write($fileBytes, 0, $fileBytes.Length)');
  L.push('    $part3 = "`r`n--$boundary--"');
  L.push('    $part3Bytes = [System.Text.Encoding]::UTF8.GetBytes($part3)');
  L.push('    $ms.Write($part3Bytes, 0, $part3Bytes.Length)');
  L.push('    $bodyBytes = $ms.ToArray()');
  L.push('    $ms.Dispose()');
  L.push('    $url = "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id"');
  L.push('    $resp = Invoke-WebRequest -Uri $url -Method POST -Headers @{ Authorization = "Bearer $AccessToken"; "Content-Type" = "multipart/related; boundary=$boundary" } -Body $bodyBytes -TimeoutSec 600 -UseBasicParsing');
  L.push('    return ($resp.StatusCode -ge 200 -and $resp.StatusCode -lt 300)');
  L.push('}');
  L.push('');
  L.push('function Invoke-DropboxUpload {');
  L.push('    param([string]$BackupFile, [string]$AccessToken, [string]$FolderPath)');
  L.push('    $fileName = Split-Path $BackupFile -Leaf');
  L.push('    $dropboxPath = if ($FolderPath) { "/$FolderPath/$fileName" } else { "/$fileName" }');
  L.push('    $dropboxPath = $dropboxPath -replace "\\\\", "/"');
  L.push('    if (-not $dropboxPath.StartsWith("/")) { $dropboxPath = "/$dropboxPath" }');
  L.push('    $url = "https://content.dropboxapi.com/2/files/upload"');
  L.push('    $apiArgs = @{ path = $dropboxPath; mode = "overwrite" } | ConvertTo-Json -Compress');
  L.push('    $fileBytes = [System.IO.File]::ReadAllBytes($BackupFile)');
  L.push('    $resp = Invoke-WebRequest -Uri $url -Method POST -Headers @{ Authorization = "Bearer $AccessToken"; "Dropbox-API-Arg" = $apiArgs } -Body $fileBytes -ContentType "application/octet-stream" -TimeoutSec 600 -UseBasicParsing');
  L.push('    return ($resp.StatusCode -ge 200 -and $resp.StatusCode -lt 300)');
  L.push('}');
  L.push('');

  // ============================================================
  // FUNCOES: Execute-BackupTask / Restore / Verify / Baremetal
  // ============================================================
  L.push('# ============================================================');
  L.push('# FUNCAO: Executar tarefa de backup (compactar + criptografar + upload)');
  L.push('# ============================================================');
  L.push('function Write-Log {');
  L.push('    param([string]$Message, [string]$Level = "INFO")');
  L.push('    try {');
  L.push('        $logPath = Join-Path $INSTALL_DIR "agent.log"');
  L.push('        Add-Content -LiteralPath $logPath -Value ("[" + (Get-Date).ToString("yyyy-MM-dd HH:mm:ss") + "] [" + $Level + "] " + $Message) -Encoding UTF8 -ErrorAction SilentlyContinue');
  L.push('    } catch { }');
  L.push('}');
  L.push('');
  L.push('function Get-BackupSourceFiles {');
  L.push('    param([string]$RootPath)');
  L.push('    $rootItem = Get-Item -LiteralPath $RootPath -Force -ErrorAction Stop');
  L.push('    $pending = New-Object System.Collections.Generic.Stack[string]');
  L.push('    $pending.Push($rootItem.FullName)');
  L.push('    while ($pending.Count -gt 0) {');
  L.push('        $current = $pending.Pop()');
  L.push('        foreach ($entry in @(Get-ChildItem -LiteralPath $current -Force -ErrorAction Stop)) {');
  L.push('            if ($entry.PSIsContainer) {');
  L.push('                if ($entry.LinkType -ne "Junction" -and $entry.LinkType -ne "SymbolicLink") { $pending.Push($entry.FullName) }');
  L.push('            } else {');
  L.push('                Write-Output $entry');
  L.push('            }');
  L.push('        }');
  L.push('    }');
  L.push('}');
  L.push('');
  L.push('function New-BackupZip {');
  L.push('    param([string]$SourceDirectory, [string]$DestinationPath)');
  L.push('    Add-Type -AssemblyName System.IO.Compression -ErrorAction Stop');
  L.push('    Add-Type -AssemblyName System.IO.Compression.FileSystem -ErrorAction Stop');
  L.push('    $destinationStream = [System.IO.File]::Open($DestinationPath, [System.IO.FileMode]::Create)');
  L.push('    try {');
  L.push('        $archive = New-Object System.IO.Compression.ZipArchive($destinationStream, [System.IO.Compression.ZipArchiveMode]::Create, $false)');
  L.push('        try {');
  L.push('            $root = (Get-Item -LiteralPath $SourceDirectory -Force).FullName.TrimEnd([char]92)');
  L.push('            foreach ($zipFile in @(Get-ChildItem -LiteralPath $SourceDirectory -Recurse -File -Force -ErrorAction Stop)) {');
  L.push('                $entryName = $zipFile.FullName.Substring($root.Length).TrimStart([char]92).Replace([char]92, [char]47)');
  L.push('                $entry = $archive.CreateEntry($entryName, [System.IO.Compression.CompressionLevel]::Optimal)');
  L.push('                $entry.LastWriteTime = $zipFile.LastWriteTime');
  L.push('                $zipInput = $null; $zipOutput = $null');
  L.push('                try {');
  L.push('                    $zipInput = [IO.File]::OpenRead($zipFile.FullName); $zipOutput = $entry.Open()');
  L.push('                    Copy-BackupStream -InputStream $zipInput -OutputStream $zipOutput -Phase "compressing" -Name $entryName -Total $zipInput.Length');
  L.push('                } finally { if ($zipOutput) { $zipOutput.Dispose() }; if ($zipInput) { $zipInput.Dispose() } }');
  L.push('            }');
  L.push('        } finally {');
  L.push('            if ($archive) { $archive.Dispose() }');
  L.push('        }');
  L.push('    } finally {');
  L.push('        $destinationStream.Dispose()');
  L.push('    }');
  L.push('}');
  L.push('');
  L.push("function Send-BackupProgress {");
  L.push("    param([string]$Phase, [string]$CurrentFile = \"\", [long]$Done = 0, [long]$Total = 0, [switch]$Force)");
  L.push("    if (-not $script:ProgressTask) { return }");
  L.push("    $now = Get-Date");
  L.push("    if (-not $Force -and $script:ProgressAt -and ($now - $script:ProgressAt).TotalSeconds -lt 30) { return }");
  L.push("    $script:ProgressAt = $now; $script:ProgressPhase = $Phase");
  L.push("    try {");
  L.push("        $body = @{ task_id = $script:ProgressTask.id; hostname = $env:COMPUTERNAME; client_id = $CLIENT_ID; phase = $Phase; current_file = $CurrentFile; bytes_done = $Done; bytes_total = $Total; files_done = $script:ProgressFiles } | ConvertTo-Json -Depth 4 -Compress");
  L.push("        $bytes = [Text.Encoding]::UTF8.GetBytes($body)");
  L.push("        $url = $URL_BACKUP_CANCELLATION -replace \"checkBackupCancellation$\", \"reportLocalBackupProgress\"");
  L.push("        Invoke-RestMethod -Uri $url -Method POST -ContentType \"application/json; charset=utf-8\" -Body $bytes -Headers @{ \"x-agent-secret\" = $AGENT_SECRET } -TimeoutSec 5 | Out-Null");
  L.push("    } catch { }");
  L.push("}");
  L.push("function Copy-BackupStream {");
  L.push("    param($InputStream, $OutputStream, [string]$Phase, [string]$Name, [long]$Total)");
  L.push("    $buffer = New-Object byte[] 1048576");
  L.push("    [long]$done = 0");
  L.push("    Send-BackupProgress -Phase $Phase -CurrentFile $Name -Total $Total");
  L.push("    while (($read = $InputStream.Read($buffer, 0, $buffer.Length)) -gt 0) {");
  L.push("        $OutputStream.Write($buffer, 0, $read)");
  L.push("        $done += $read");
  L.push("        Send-BackupProgress -Phase $Phase -CurrentFile $Name -Done $done -Total $Total");
  L.push("    }");
  L.push("    Send-BackupProgress -Phase $Phase -CurrentFile $Name -Done $done -Total $Total");
  L.push("}");
  L.push("function Copy-BackupSource {");
  L.push("    param([string]$Source, [string]$Destination)");
  L.push("    $inputFile = $null; $outputFile = $null; $copyComplete = $false");
  L.push("    try {");
  L.push("        $inputFile = [IO.File]::OpenRead($Source)");
  L.push("        $outputFile = [IO.File]::Create($Destination)");
  L.push("        Copy-BackupStream -InputStream $inputFile -OutputStream $outputFile -Phase \"copying\" -Name $Source -Total $inputFile.Length");
  L.push("        $copyComplete = $true");
  L.push("    } finally {");
  L.push("        if ($outputFile) { $outputFile.Dispose() }");
  L.push("        if ($inputFile) { $inputFile.Dispose() }");
  L.push("        if (-not $copyComplete -and (Test-Path -LiteralPath $Destination)) { Remove-Item -LiteralPath $Destination -Force -ErrorAction SilentlyContinue }");
  L.push("    }");
  L.push("    $sourceInfo = Get-Item -LiteralPath $Source -Force");
  L.push("    (Get-Item -LiteralPath $Destination -Force).LastWriteTime = $sourceInfo.LastWriteTime");
  L.push("    $script:ProgressFiles++");
  L.push("}");
  L.push('function Get-S3ObjectLength {');
  L.push('    param([string]$Endpoint, [string]$Region, [string]$Bucket, [string]$AccessKey, [string]$SecretKey, [string]$ObjectKey, [string]$OutFile)');
  L.push('    $service = "s3"');
  L.push('    $regionVal = if ($Region) { $Region } else { "us-east-1" }');
  L.push('    $epHost = $Endpoint -replace "^https?://", "" -replace "/.*$", ""');
  L.push('    $now = [DateTime]::UtcNow');
  L.push('    $amzDate = $now.ToString("yyyyMMddTHHmmssZ")');
  L.push('    $dateStamp = $now.ToString("yyyyMMdd")');
  L.push('    $payloadHash = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"');
  L.push('    $canonicalUri = "/$Bucket/$ObjectKey"');
  L.push('    $canonicalHeaders = "host:$epHost`nx-amz-content-sha256:$payloadHash`nx-amz-date:$amzDate`n"');
  L.push('    $signedHeaders = "host;x-amz-content-sha256;x-amz-date"');
  L.push('    $canonicalRequest = "HEAD`n$canonicalUri`n`n$canonicalHeaders`n$signedHeaders`n$payloadHash"');
  L.push('    $sha = [System.Security.Cryptography.SHA256]::Create()');
  L.push('    $crHash = -join ($sha.ComputeHash([System.Text.Encoding]::UTF8.GetBytes($canonicalRequest)) | ForEach-Object { $_.ToString("x2") })');
  L.push('    $scope = "$dateStamp/$regionVal/$service/aws4_request"');
  L.push('    $stringToSign = "AWS4-HMAC-SHA256`n$amzDate`n$scope`n$crHash"');
  L.push('    $hmac = New-Object System.Security.Cryptography.HMACSHA256');
  L.push('    $hmac.Key = [System.Text.Encoding]::UTF8.GetBytes("AWS4" + $SecretKey)');
  L.push('    $kDate = $hmac.ComputeHash([System.Text.Encoding]::UTF8.GetBytes($dateStamp))');
  L.push('    $hmac.Key = $kDate');
  L.push('    $kRegion = $hmac.ComputeHash([System.Text.Encoding]::UTF8.GetBytes($regionVal))');
  L.push('    $hmac.Key = $kRegion');
  L.push('    $kService = $hmac.ComputeHash([System.Text.Encoding]::UTF8.GetBytes($service))');
  L.push('    $hmac.Key = $kService');
  L.push('    $kSigning = $hmac.ComputeHash([System.Text.Encoding]::UTF8.GetBytes("aws4_request"))');
  L.push('    $hmac.Key = $kSigning');
  L.push('    $signature = -join ($hmac.ComputeHash([System.Text.Encoding]::UTF8.GetBytes($stringToSign)) | ForEach-Object { $_.ToString("x2") })');
  L.push('    $authHeader = "AWS4-HMAC-SHA256 Credential=$AccessKey/$scope, SignedHeaders=$signedHeaders, Signature=$signature"');
  L.push('    $downloadUrl = "https://$epHost/$Bucket/$ObjectKey"');
  L.push('    $headers = @{ Authorization = $authHeader; "x-amz-content-sha256" = $payloadHash; "x-amz-date" = $amzDate }');
  L.push('    try {');
  L.push('        $headResponse = Invoke-WebRequest -Uri $downloadUrl -Method HEAD -Headers $headers -TimeoutSec 30 -UseBasicParsing');
  L.push('        return [long]$headResponse.Headers["Content-Length"]');
  L.push('    } catch { if ($_.Exception.Response -and [int]$_.Exception.Response.StatusCode -eq 404) { return [long]-1 }; throw }');

  L.push('}');
  L.push('');
  L.push("function Publish-LocalSnapshot {");
  L.push("    param($Task, [string]$StagingDir, [string]$TempDir)");
  L.push("    if (-not $script:BackupOriginalPaths) { $script:BackupOriginalPaths = @{} }");
  L.push("    $p = $Task.parameters");
  L.push("    Add-Type -AssemblyName System.IO.Compression");
  L.push("    Add-Type -AssemblyName System.IO.Compression.FileSystem");
  L.push("    $root = (Get-Item -LiteralPath $StagingDir).FullName.TrimEnd([char]92)");
  L.push("    $prefix = \"local-jobs/$($p.backup_job_id)\"");
  L.push("    $keyHash = -join ([Security.Cryptography.SHA256]::Create().ComputeHash([Text.Encoding]::UTF8.GetBytes([string]$p.encryption_password)) | ForEach-Object { $_.ToString(\"x2\") })");
  L.push("    $files = New-Object System.Collections.Generic.List[object]");
  L.push("    [long]$uploadedBytes = 0");
  L.push("    [long]$storedBytes = 0");
  L.push("    foreach ($file in @(Get-ChildItem -LiteralPath $StagingDir -Recurse -File -Force -ErrorAction Stop)) {");
  L.push("        Send-BackupProgress -Phase preparing -CurrentFile $file.FullName");
  L.push("        $hash = (Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256 -ErrorAction Stop).Hash.ToLowerInvariant()");
  L.push("        $extension = if ($p.encryption_enabled) { \"enc\" } else { \"zip\" }");
  L.push("        $objectKey = \"$prefix/objects/$hash-$keyHash.$extension\"");
  L.push("        $storedLength = Get-S3ObjectLength -Endpoint $p.endpoint -Region $p.region -Bucket $p.bucket -AccessKey $p.access_key_id -SecretKey $p.secret_access_key -ObjectKey $objectKey");
  L.push("        if ($storedLength -lt 0) {");
  L.push("            $zipPath = Join-Path $TempDir \"object.zip\"");
  L.push("            $stream = [IO.File]::Create($zipPath)");
  L.push("            $archive = $null; $fileInput = $null; $entryOutput = $null");
  L.push("            try {");
  L.push("                $archive = New-Object IO.Compression.ZipArchive($stream, [IO.Compression.ZipArchiveMode]::Create, $false)");
  L.push("                $entry = $archive.CreateEntry(\"content\", [IO.Compression.CompressionLevel]::Optimal)");
  L.push("                $fileInput = [IO.File]::OpenRead($file.FullName); $entryOutput = $entry.Open()");
  L.push("                Copy-BackupStream -InputStream $fileInput -OutputStream $entryOutput -Phase compressing -Name $file.FullName -Total $fileInput.Length");
  L.push("            } finally {");
  L.push("                if ($entryOutput) { $entryOutput.Dispose() }");
  L.push("                if ($fileInput) { $fileInput.Dispose() }");
  L.push("                if ($archive) { $archive.Dispose() }");
  L.push("                $stream.Dispose()");
  L.push("            }");
  L.push("            $uploadFile = $zipPath");
  L.push("            if ($p.encryption_enabled) {");
  L.push("                if (-not $p.encryption_password) { throw \"Senha de criptografia ausente\" }");
  L.push("                $encPath = Join-Path $TempDir \"object.enc\"");
  L.push("                $aes = [Security.Cryptography.Aes]::Create()");
  L.push("                $aes.KeySize = 256; $aes.Mode = [Security.Cryptography.CipherMode]::CBC; $aes.Padding = [Security.Cryptography.PaddingMode]::PKCS7");
  L.push("                $aes.Key = [Security.Cryptography.SHA256]::Create().ComputeHash([Text.Encoding]::UTF8.GetBytes($p.encryption_password))");
  L.push("                $aes.GenerateIV()");
  L.push("                $input = $null; $output = $null; $crypto = $null");
  L.push("                try {");
  L.push("                    $input = [IO.File]::OpenRead($zipPath); $output = [IO.File]::Create($encPath)");
  L.push("                    $output.Write($aes.IV, 0, $aes.IV.Length)");
  L.push("                    $crypto = New-Object Security.Cryptography.CryptoStream($output, $aes.CreateEncryptor(), [Security.Cryptography.CryptoStreamMode]::Write)");
  L.push("                    Copy-BackupStream -InputStream $input -OutputStream $crypto -Phase encrypting -Name $file.FullName -Total $input.Length");
  L.push("                    $crypto.FlushFinalBlock()");
  L.push("                } finally {");
  L.push("                    if ($crypto) { $crypto.Dispose() }; if ($input) { $input.Dispose() }; if ($output) { $output.Dispose() }; $aes.Dispose()");
  L.push("                }");
  L.push("                $uploadFile = $encPath");
  L.push("            }");
  L.push("            if (-not (Invoke-S3Upload -FilePath $uploadFile -Endpoint $p.endpoint -Region $p.region -Bucket $p.bucket -AccessKey $p.access_key_id -SecretKey $p.secret_access_key -ObjectKey $objectKey)) { throw \"Falha ao enviar arquivo\" }");
  L.push("            $storedLength = (Get-Item -LiteralPath $uploadFile).Length");
  L.push("            $uploadedBytes += $storedLength");
  L.push("        }");
  L.push("        if ($storedLength -lt 22) { throw \"Objeto de backup inválido\" }");
  L.push("        $storedBytes += $storedLength");
  L.push("        $relative = $file.FullName.Substring($root.Length).TrimStart([char]92).Replace([char]92,[char]47)");
  L.push("        $files.Add(@{ path = $relative; source_path = [string]$script:BackupOriginalPaths[$file.FullName]; object_key = $objectKey; size = $file.Length; stored_size = $storedLength; modified_at = $file.LastWriteTimeUtc.ToString(\"o\"); sha256 = $hash })");
  L.push("    }");
  L.push("    if ($files.Count -eq 0) { throw \"Nenhum arquivo para publicar\" }");
  L.push("    $manifest = @{ format = \"sentix-local-v2\"; job_id = $p.backup_job_id; created_at = [DateTime]::UtcNow.ToString(\"o\"); files = @($files.ToArray()) } | ConvertTo-Json -Depth 6 -Compress");
  L.push("    $manifestBytes = [Text.Encoding]::UTF8.GetBytes($manifest)");
  L.push("    if ($manifestBytes.Length -gt 16MB) { throw \"Catálogo excede o limite seguro\" }");
  L.push("    $manifestPath = Join-Path $TempDir \"manifest.json\"");
  L.push("    [IO.File]::WriteAllBytes($manifestPath, $manifestBytes)");
  L.push("    $manifestKey = \"$prefix/snapshots/$($Task.id).json\"");
  L.push("    if (-not (Invoke-S3Upload -FilePath $manifestPath -Endpoint $p.endpoint -Region $p.region -Bucket $p.bucket -AccessKey $p.access_key_id -SecretKey $p.secret_access_key -ObjectKey $manifestKey)) { throw \"Falha ao publicar catálogo\" }");
  L.push("    return @{ success = $true; message = \"Copia versionada: $($files.Count) arquivos; somente conteudo novo foi enviado\"; files_backed_up = $files.Count; size_mb = [math]::Round($storedBytes / 1MB, 2); uploaded_size_mb = [math]::Round(($uploadedBytes + $manifestBytes.Length) / 1MB, 4); backup_file_path = $manifestKey; snapshot_format = \"sentix-local-v2\" }");
  L.push("}");
  L.push('function Execute-BackupTask {');
  L.push('    param($Task)');
  L.push('    $p = $Task.parameters');
  L.push('    $startTime = Get-Date');
  L.push('    $script:ProgressTask = $Task; $script:ProgressAt = $null; $script:ProgressFiles = 0');
  L.push('    Send-BackupProgress -Phase "preparing" -Force');
  L.push('    $tempDir = Join-Path $env:TEMP ("tecin_backup_" + [Guid]::NewGuid().ToString("N").Substring(0,8))');
  L.push('    New-Item -ItemType Directory -Path $tempDir -Force | Out-Null');
  L.push('    try {');
  L.push('        $stagingDir = Join-Path $tempDir "staging"');
  L.push('        New-Item -ItemType Directory -Path $stagingDir -Force | Out-Null');
  L.push('        $script:BackupOriginalPaths = @{}');
  L.push('        $fileCount = 0');
  L.push('        $paths = @()');
  L.push('        foreach ($candidate in @($p.source_paths | Sort-Object { ([string]$_).Length })) {');
  L.push('            $normalized = ([string]$candidate).Trim().Replace([char]47,[char]92).TrimEnd([char]92)');
  L.push('            if (-not $normalized) { continue }');
  L.push('            $covered = $false');
  L.push('            foreach ($selectedSource in $paths) {');
  L.push('                $parentKey = ([string]$selectedSource).TrimEnd([char]92)');
  L.push('                if ($normalized.Equals($parentKey,[StringComparison]::OrdinalIgnoreCase) -or $normalized.StartsWith($parentKey + [char]92,[StringComparison]::OrdinalIgnoreCase)) { $covered = $true; break }');
  L.push('            }');
  L.push('            if (-not $covered) { $paths += $candidate }');
  L.push('        }');
  L.push('        $backupType = "full" # cada execucao publica um ponto de restauracao completo');
  L.push('        $mappedShares = @()');
  L.push('        if ($p.source_username -and $p.source_password) {');
  L.push('            foreach ($srcPath in $paths) {');
  L.push('                if ($srcPath.Length -ge 2 -and $srcPath[0] -eq [char]92 -and $srcPath[1] -eq [char]92) {');
  L.push('                    $shareRoot = Split-Path -Path $srcPath -Qualifier');
  L.push('                    if ($shareRoot -and $mappedShares -notcontains $shareRoot) {');
  L.push('                        & net.exe use $shareRoot $p.source_password "/user:$($p.source_username)" "/persistent:no" | Out-Null');
  L.push('                        if ($LASTEXITCODE -ne 0 -and -not (Test-Path $shareRoot)) { throw "Sem acesso ao compartilhamento $shareRoot" }');
  L.push('                        $mappedShares += $shareRoot');
  L.push('                    }');
  L.push('                }');
  L.push('            }');
  L.push('        }');
  L.push('        $skippedCount = 0');
  L.push('        $zipDateFloor = [datetime]"1980-01-01T00:00:00"');
  L.push('        $zipDateCeiling = [datetime]"2107-12-31T23:59:58"');
  L.push('        $sourceIndex = 0');
  L.push('        foreach ($srcPath in $paths) {');
  L.push('            $sourceIndex++');
  L.push('            if (Test-Path -LiteralPath $srcPath -PathType Container) {');
  L.push('                $sourceItem = Get-Item -LiteralPath $srcPath -Force -ErrorAction Stop');
  L.push('                $trimmed = $sourceItem.FullName.TrimEnd([char]92)');
  L.push('                $leaf = ("origem_" + $sourceIndex + "_" + ($sourceItem.Name -replace "[^A-Za-z0-9 ._-]", "_"))');
  L.push('                if ([string]::IsNullOrWhiteSpace($leaf)) { $leaf = (($sourceItem.FullName -replace "[^A-Za-z0-9_-]", "_").Trim("_")); if (-not $leaf) { $leaf = "origem_$sourceIndex" } }');
  L.push('                foreach ($f in @(Get-BackupSourceFiles -RootPath $sourceItem.FullName)) {');
  L.push('                    try {');
  L.push('                        $relPath = $f.FullName.Substring($trimmed.Length).TrimStart([char]92)');
  L.push('                        $destFile = Join-Path $stagingDir (Join-Path $leaf $relPath)');
  L.push('                        $destDir = Split-Path $destFile -Parent');
  L.push('                        if (-not (Test-Path -LiteralPath $destDir)) { New-Item -ItemType Directory -Path $destDir -Force | Out-Null }');
  L.push('                        Copy-BackupSource -Source $f.FullName -Destination $destFile');
  L.push('                        $script:BackupOriginalPaths[$destFile] = $f.FullName');
  L.push('                        $copied = Get-Item -LiteralPath $destFile -Force -ErrorAction Stop');
  L.push('                        if ($copied.LastWriteTime -lt $zipDateFloor -or $copied.LastWriteTime -gt $zipDateCeiling) { $copied.LastWriteTime = Get-Date }');
  L.push('                        $copied.Attributes = [System.IO.FileAttributes]::Normal');
  L.push('                        $fileCount++');
  L.push('                    } catch {');
  L.push('                        $skippedCount++');
  L.push('                        Write-Log "Arquivo ignorado: $($f.FullName) - $($_.Exception.Message)" "WARN"');
  L.push('                    }');
  L.push('                }');
  L.push('            } elseif (Test-Path -LiteralPath $srcPath -PathType Leaf) {');
  L.push('                try {');
  L.push('                    $destFile = Join-Path $stagingDir ("origem_${sourceIndex}_" + (Split-Path $srcPath -Leaf))');
  L.push('                    Copy-BackupSource -Source $srcPath -Destination $destFile');
  L.push('                    $script:BackupOriginalPaths[$destFile] = (Get-Item -LiteralPath $srcPath).FullName');
  L.push('                    $copied = Get-Item -LiteralPath $destFile -Force -ErrorAction Stop');
  L.push('                    if ($copied.LastWriteTime -lt $zipDateFloor -or $copied.LastWriteTime -gt $zipDateCeiling) { $copied.LastWriteTime = Get-Date }');
  L.push('                    $copied.Attributes = [System.IO.FileAttributes]::Normal');
  L.push('                    $fileCount++');
  L.push('                } catch {');
  L.push('                    $skippedCount++');
  L.push('                    Write-Log "Arquivo ignorado: $srcPath - $($_.Exception.Message)" "WARN"');
  L.push('                }');
  L.push('            } else {');
  L.push('                $skippedCount++');
  L.push('                Write-Log "Origem inexistente: $srcPath" "WARN"');
  L.push('            }');
  L.push('        }');
  L.push('        if ($p.database_backup_enabled -and $p.database_type -and $p.database_connection_string) {');
  L.push('            $dbDump = Invoke-DatabaseDump -DbType $p.database_type -ConnStr $p.database_connection_string -OutDir $stagingDir');
  L.push('            if ($dbDump) { $fileCount++ }');
  L.push('        }');
  L.push('        if ($skippedCount -gt 0) { throw "$skippedCount arquivo(s) ou origem(ns) não copiados. A cópia não será marcada como concluída." }');
  L.push('        if ($fileCount -eq 0) { return @{ success = $false; message = "Nenhum arquivo encontrado"; files_backed_up = 0; size_mb = 0 } }');
  L.push('        if ($Task.task_type -in @("backup_full", "backup_incremental") -and ($p.storage_type -eq "s3_compatible" -or $p.storage_type -eq "tecin_managed")) { return (Publish-LocalSnapshot -Task $Task -StagingDir $stagingDir -TempDir $tempDir) }');
  L.push('        $timestamp = (Get-Date).ToString("yyyyMMdd_HHmmss")');
  L.push('        $zipName = "${env:COMPUTERNAME}_${backupType}_${timestamp}.zip"');
  L.push('        $zipPath = Join-Path $tempDir $zipName');
  L.push('        Send-BackupProgress -Phase "compressing" -Force');
  L.push('        New-BackupZip -SourceDirectory $stagingDir -DestinationPath $zipPath');
  L.push('        $uploadFile = $zipPath');
  L.push('        $uploadName = $zipName');
  L.push('        if ($p.encryption_enabled -and $p.encryption_password) {');
  L.push('            $encName = [System.IO.Path]::ChangeExtension($zipName, ".enc")');
  L.push('            $encPath = Join-Path $tempDir $encName');
  L.push('            $aes = [System.Security.Cryptography.Aes]::Create()');
  L.push('            $aes.Mode = [System.Security.Cryptography.CipherMode]::CBC');
  L.push('            $aes.Padding = [System.Security.Cryptography.PaddingMode]::PKCS7');
  L.push('            $aes.KeySize = 256');
  L.push('            $aes.Key = [System.Security.Cryptography.SHA256]::Create().ComputeHash([System.Text.Encoding]::UTF8.GetBytes($p.encryption_password))');
  L.push('            $aes.GenerateIV()');
  L.push('            $sourceStream = [System.IO.File]::OpenRead($zipPath)');
  L.push('            $destStream = [System.IO.File]::Create($encPath)');
  L.push('            $destStream.Write($aes.IV, 0, $aes.IV.Length)');
  L.push('            $cryptoStream = New-Object System.Security.Cryptography.CryptoStream($destStream, $aes.CreateEncryptor(), [System.Security.Cryptography.CryptoStreamMode]::Write)');
  L.push('            Copy-BackupStream -InputStream $sourceStream -OutputStream $cryptoStream -Phase "encrypting" -Name $zipName -Total $sourceStream.Length');
  L.push('            $cryptoStream.FlushFinalBlock()');
  L.push('            $cryptoStream.Dispose(); $sourceStream.Dispose(); $destStream.Dispose()');
  L.push('            $uploadFile = $encPath; $uploadName = $encName; $aes.Dispose()');
  L.push('        }');
  L.push('        $sizeMb = [math]::Round((Get-Item $uploadFile).Length / 1MB, 2)');
  L.push('        $subfolder = ([string]$p.subfolder).Trim("/")');
  L.push('        $datePart = (Get-Date).ToString("yyyy-MM-dd")');
  L.push('        $objectKey = ""; $uploaded = $false');
  L.push('        switch ($p.storage_type) {');
  L.push('            "s3_compatible" {');
  L.push('                $objectKey = if ($subfolder) { "$subfolder/${env:COMPUTERNAME}/$datePart/$uploadName" } else { "${env:COMPUTERNAME}/$datePart/$uploadName" }');
  L.push('                $uploaded = Invoke-S3Upload -FilePath $uploadFile -Endpoint $p.endpoint -Region $p.region -Bucket $p.bucket -AccessKey $p.access_key_id -SecretKey $p.secret_access_key -ObjectKey $objectKey');
  L.push('            }');
  L.push('            "tecin_managed" {');
  L.push('                $objectKey = if ($subfolder) { "$subfolder/${env:COMPUTERNAME}/$datePart/$uploadName" } else { "${env:COMPUTERNAME}/$datePart/$uploadName" }');
  L.push('                $uploaded = Invoke-S3Upload -FilePath $uploadFile -Endpoint $p.endpoint -Region $p.region -Bucket $p.bucket -AccessKey $p.access_key_id -SecretKey $p.secret_access_key -ObjectKey $objectKey');
  L.push('            }');
  L.push('            "local" {');
  L.push('                $uploaded = Invoke-LocalBackup -BackupFile $uploadFile -LocalPath $p.local_path -Subfolder "${env:COMPUTERNAME}\\$datePart"');
  L.push('                $objectKey = Join-Path $p.local_path "${env:COMPUTERNAME}\\$datePart\\$uploadName"');
  L.push('            }');
  L.push('            "smb_share" {');
  L.push('                $uploaded = Invoke-SmbUpload -BackupFile $uploadFile -SmbPath $p.smb_path -Username $p.smb_username -Password $p.smb_password -Subfolder "${env:COMPUTERNAME}\\$datePart"');
  L.push('                $objectKey = "$($p.smb_path)\\${env:COMPUTERNAME}\\$datePart\\$uploadName"');
  L.push('            }');
  L.push('            "onedrive" {');
  L.push('                $folderPath = if ($subfolder) { "$subfolder/${env:COMPUTERNAME}/$datePart" } else { "${env:COMPUTERNAME}/$datePart" }');
  L.push('                $uploaded = Invoke-OneDriveUpload -BackupFile $uploadFile -AccessToken $p.cloud_access_token -FolderPath $folderPath');
  L.push('                $objectKey = "$folderPath/$uploadName"');
  L.push('            }');
  L.push('            "gdrive" {');
  L.push('                $folderPath = if ($subfolder) { "$subfolder/${env:COMPUTERNAME}/$datePart" } else { "${env:COMPUTERNAME}/$datePart" }');
  L.push('                $uploaded = Invoke-GDriveUpload -BackupFile $uploadFile -AccessToken $p.cloud_access_token -FolderPath $folderPath');
  L.push('                $objectKey = "$folderPath/$uploadName"');
  L.push('            }');
  L.push('            "dropbox" {');
  L.push('                $folderPath = if ($subfolder) { "$subfolder/${env:COMPUTERNAME}/$datePart" } else { "${env:COMPUTERNAME}/$datePart" }');
  L.push('                $uploaded = Invoke-DropboxUpload -BackupFile $uploadFile -AccessToken $p.cloud_access_token -FolderPath $folderPath');
  L.push('                $objectKey = "$folderPath/$uploadName"');
  L.push('            }');
  L.push('            default { $uploaded = $false }');
  L.push('        }');
  L.push('        if (-not $uploaded) { return @{ success = $false; message = "Falha no upload ($($p.storage_type))"; files_backed_up = $fileCount; size_mb = $sizeMb } }');
  L.push('        $durationMs = [math]::Round(((Get-Date) - $startTime).TotalMilliseconds, 0)');
  L.push('        return @{ success = $true; message = "Backup: $fileCount arquivos, $sizeMb MB ($skippedCount ignorados)"; files_backed_up = $fileCount; size_mb = $sizeMb; backup_file_path = $objectKey; duration_ms = $durationMs }');
  L.push('    } catch {');
  L.push('        $detail = $_.Exception.Message');
  L.push('        if ($_.InvocationInfo.ScriptLineNumber) { $detail += " (linha $($_.InvocationInfo.ScriptLineNumber))" }');
  L.push('        Write-Log "Falha no backup: $detail" "ERROR"');
  L.push('        return @{ success = $false; message = $detail; files_backed_up = 0; size_mb = 0 }');
  L.push('    } finally {');
  L.push('        $script:ProgressTask = $null');
  L.push('        foreach ($shareRoot in @($mappedShares)) { & net.exe use $shareRoot /delete /y | Out-Null }');
  L.push('        Remove-Item -Path $tempDir -Recurse -Force -ErrorAction SilentlyContinue');
  L.push('    }');
  L.push('}');
  L.push('');

  // Execute-RestoreTask
  L.push('# ============================================================');
  L.push('# FUNCAO: Executar restore (download + descriptografar + extrair)');
  L.push('# ============================================================');
  L.push("function Read-LocalSnapshot {");
  L.push("    param($Task, [string]$TempDir, [switch]$VerifyOnly)");
  L.push("    $p = $Task.parameters");
  L.push("    Add-Type -AssemblyName System.IO.Compression");
  L.push("    Add-Type -AssemblyName System.IO.Compression.FileSystem");
  L.push("    $catalogPath = Join-Path $TempDir \"catalog.json\"");
  L.push("    if (-not (Invoke-S3Download -Endpoint $p.endpoint -Region $p.region -Bucket $p.bucket -AccessKey $p.access_key_id -SecretKey $p.secret_access_key -ObjectKey $p.backup_file_path -OutFile $catalogPath)) { throw \"Falha ao ler catalogo\" }");
  L.push("    if ((Get-Item -LiteralPath $catalogPath).Length -gt 16MB) { throw \"Catalogo excede limite\" }");
  L.push("    $catalog = [IO.File]::ReadAllText($catalogPath) | ConvertFrom-Json");
  L.push("    if ($catalog.format -ne \"sentix-local-v2\" -or $catalog.job_id -ne $p.backup_job_id -or @($catalog.files).Count -eq 0) { throw \"Catalogo invalido\" }");
  L.push("    $objectPrefix = \"local-jobs/$($p.backup_job_id)/objects/\"");
  L.push("    $restoreRoot = $null");
  L.push("    if (-not $VerifyOnly) {");
  L.push("        $base = if ($p.restore_path) { $p.restore_path } else { \"C:\\RestoredBackup\" }");
  L.push("        $restoreRoot = [IO.Path]::GetFullPath((Join-Path $base (\"Sentix-Restore-\" + [Guid]::NewGuid().ToString(\"N\"))))");
  L.push("        New-Item -ItemType Directory -Path $restoreRoot -ErrorAction Stop | Out-Null");
  L.push("    }");
  L.push("    $count = 0");
  L.push("    $names = @{}");
  L.push("    foreach ($file in @($catalog.files)) {");
  L.push("        $parts = ([string]$file.path).Replace([char]92,[char]47).Split([char]47)");
  L.push("        if ($parts.Count -eq 0) { throw \"Caminho vazio\" }");
  L.push("        foreach ($part in $parts) {");
  L.push("            if (-not $part -or $part -eq \".\" -or $part -eq \"..\" -or $part -match '[<>:\"|?*\\x00-\\x1f]' -or $part -match '[. ]$' -or $part -match '^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(\\.|$)') { throw \"Caminho inseguro\" }");
  L.push("        }");
  L.push("        if ($names.ContainsKey($file.path)) { throw \"Caminho duplicado\" }; $names[$file.path] = $true");
  L.push("        if (-not $file.object_key.StartsWith($objectPrefix) -or $file.object_key.Substring($objectPrefix.Length) -notmatch '^[a-f0-9]{64}-[a-f0-9]{64}\\.(zip|enc)$') { throw \"Objeto fora do job\" }");
  L.push("        if ($p.restore_selected_files -and $p.restore_selected_files.Count -gt 0 -and -not $VerifyOnly) {");
  L.push("            $include = $false");
  L.push("            foreach ($selectedPath in $p.restore_selected_files) { if ($file.path -like $selectedPath -or $file.path.Replace([char]47,[char]92) -like $selectedPath) { $include = $true } }");
  L.push("            if (-not $include) { continue }");
  L.push("        }");
  L.push("        $objectPath = Join-Path $TempDir \"snapshot-object\"");
  L.push("        if (-not (Invoke-S3Download -Endpoint $p.endpoint -Region $p.region -Bucket $p.bucket -AccessKey $p.access_key_id -SecretKey $p.secret_access_key -ObjectKey $file.object_key -OutFile $objectPath)) { throw \"Falha ao baixar objeto\" }");
  L.push("        $zipPath = Join-Path $TempDir \"snapshot-object.zip\"");
  L.push("        if ($file.object_key.EndsWith(\".enc\")) {");
  L.push("            if (-not $p.encryption_password) { throw \"Senha obrigatoria\" }");
  L.push("            $aes = [Security.Cryptography.Aes]::Create()");
  L.push("            $aes.Key = [Security.Cryptography.SHA256]::Create().ComputeHash([Text.Encoding]::UTF8.GetBytes($p.encryption_password))");
  L.push("            $encryptedInput = $null; $plainOutput = $null; $decryptStream = $null");
  L.push("            try {");
  L.push("                $encryptedInput = [IO.File]::OpenRead($objectPath)");
  L.push("                $iv = New-Object byte[] 16");
  L.push("                if ($encryptedInput.Read($iv,0,16) -ne 16) { throw \"Objeto criptografado invalido\" }");
  L.push("                $aes.IV = $iv");
  L.push("                $decryptStream = New-Object Security.Cryptography.CryptoStream($encryptedInput,$aes.CreateDecryptor(),[Security.Cryptography.CryptoStreamMode]::Read)");
  L.push("                $plainOutput = [IO.File]::Create($zipPath)");
  L.push("                $decryptStream.CopyTo($plainOutput)");
  L.push("            } finally { if ($plainOutput) { $plainOutput.Dispose() }; if ($decryptStream) { $decryptStream.Dispose() }; if ($encryptedInput) { $encryptedInput.Dispose() }; $aes.Dispose() }");
  L.push("        } else { Copy-Item -LiteralPath $objectPath -Destination $zipPath -Force -ErrorAction Stop }");
  L.push("        $archive = [IO.Compression.ZipFile]::OpenRead($zipPath)");
  L.push("        $entryInput = $null; $entryOutput = $null");
  L.push("        $plainPath = Join-Path $TempDir \"snapshot-content\"");
  L.push("        try {");
  L.push("            if ($archive.Entries.Count -ne 1 -or $archive.Entries[0].Length -ne $file.size) { throw \"Conteudo divergente\" }");
  L.push("            $entryInput = $archive.Entries[0].Open()");
  L.push("            $entryOutput = [IO.File]::Create($plainPath)");
  L.push("            $entryInput.CopyTo($entryOutput)");
  L.push("        } finally { if ($entryOutput) { $entryOutput.Dispose() }; if ($entryInput) { $entryInput.Dispose() }; $archive.Dispose() }");
  L.push("        $actualHash = (Get-FileHash -LiteralPath $plainPath -Algorithm SHA256).Hash.ToLowerInvariant()");
  L.push("        if ($actualHash -ne $file.sha256) { throw \"Integridade do arquivo nao confere\" }");
  L.push("        if (-not $VerifyOnly) {");
  L.push("            $destination = [IO.Path]::GetFullPath((Join-Path $restoreRoot ([string]$file.path).Replace([char]47,[char]92)))");
  L.push("            if (-not $destination.StartsWith($restoreRoot + [char]92,[StringComparison]::OrdinalIgnoreCase)) { throw \"Destino fora da restauracao\" }");
  L.push("            New-Item -ItemType Directory -Path (Split-Path $destination -Parent) -Force -ErrorAction Stop | Out-Null");
  L.push("            Copy-Item -LiteralPath $plainPath -Destination $destination -ErrorAction Stop");
  L.push("        }");
  L.push("        $count++");
  L.push("    }");
  L.push("    return @{ success = $true; verified = $true; files_backed_up = $count; size_mb = 0; message = \"Arquivos verificados: $count\"; backup_file_path = $p.backup_file_path }");
  L.push("}");
  L.push('function Execute-RestoreTask {');
  L.push('    param($Task)');
  L.push('    $p = $Task.parameters');
  L.push('    $startTime = Get-Date');
  L.push('    $tempDir = Join-Path $env:TEMP ("tecin_restore_" + [Guid]::NewGuid().ToString("N").Substring(0,8))');
  L.push('    New-Item -ItemType Directory -Path $tempDir -Force | Out-Null');
  L.push('    try {');
  L.push('        if ($p.backup_file_path.EndsWith(".json")) { return (Read-LocalSnapshot -Task $Task -TempDir $tempDir) }');
  L.push('        $downloadPath = Join-Path $tempDir "backup_download"');
  L.push('        $downloaded = Invoke-S3Download -Endpoint $p.endpoint -Region $p.region -Bucket $p.bucket -AccessKey $p.access_key_id -SecretKey $p.secret_access_key -ObjectKey $p.backup_file_path -OutFile $downloadPath');
  L.push('        if (-not $downloaded) { return @{ success = $false; message = "Falha no download"; files_backed_up = 0; size_mb = 0 } }');
  L.push('        $workFile = $downloadPath');
  L.push('        if ($p.encryption_enabled -and $p.encryption_password) {');
  L.push('            $aes = [System.Security.Cryptography.Aes]::Create()');
  L.push('            $aes.Mode = [System.Security.Cryptography.CipherMode]::CBC');
  L.push('            $aes.Padding = [System.Security.Cryptography.PaddingMode]::PKCS7');
  L.push('            $aes.KeySize = 256');
  L.push('            $aes.Key = [System.Security.Cryptography.SHA256]::Create().ComputeHash([System.Text.Encoding]::UTF8.GetBytes($p.encryption_password))');
  L.push('            $sourceStream = [System.IO.File]::OpenRead($downloadPath)');
  L.push('            $iv = New-Object byte[] 16');
  L.push('            if ($sourceStream.Read($iv, 0, 16) -ne 16) { throw "Backup criptografado inválido" }');
  L.push('            $aes.IV = $iv');
  L.push('            $zipPath = Join-Path $tempDir "backup_restored.zip"');
  L.push('            $destStream = [System.IO.File]::Create($zipPath)');
  L.push('            $cryptoStream = New-Object System.Security.Cryptography.CryptoStream($sourceStream, $aes.CreateDecryptor(), [System.Security.Cryptography.CryptoStreamMode]::Read)');
  L.push('            $cryptoStream.CopyTo($destStream)');
  L.push('            $cryptoStream.Dispose(); $sourceStream.Dispose(); $destStream.Dispose()');
  L.push('            $workFile = $zipPath; $aes.Dispose()');
  L.push('        }');
  L.push('        $extractDir = Join-Path $tempDir "extracted"');
  L.push('        New-Item -ItemType Directory -Path $extractDir -Force | Out-Null');
  L.push('        Expand-Archive -Path $workFile -DestinationPath $extractDir -Force');
  L.push('        $restoreBase = if ($p.restore_path) { $p.restore_path } else { "C:\\RestoredBackup" }');
  L.push('        if (-not (Test-Path $restoreBase)) { New-Item -ItemType Directory -Path $restoreBase -Force | Out-Null }');
  L.push('        $restoredCount = 0');
  L.push('        $files = Get-ChildItem -Path $extractDir -Recurse -File -ErrorAction SilentlyContinue');
  L.push('        if ($p.restore_selected_files -and $p.restore_selected_files.Count -gt 0) {');
  L.push('            $files = $files | Where-Object {');
  L.push('                $rel = $_.FullName.Substring($extractDir.Length + 1)');
  L.push('                foreach ($sel in $p.restore_selected_files) { if ($rel -like $sel) { return $true } }');
  L.push('                return $false');
  L.push('            }');
  L.push('        }');
  L.push('        foreach ($f in $files) {');
  L.push('            $relPath = $f.FullName.Substring($extractDir.Length + 1)');
  L.push('            $destFile = Join-Path $restoreBase $relPath');
  L.push('            $destDir = Split-Path $destFile -Parent');
  L.push('            if (-not (Test-Path $destDir)) { New-Item -ItemType Directory -Path $destDir -Force | Out-Null }');
  L.push('            Copy-Item -Path $f.FullName -Destination $destFile -Force');
  L.push('            $restoredCount++');
  L.push('        }');
  L.push('        $durationMs = [math]::Round(((Get-Date) - $startTime).TotalMilliseconds, 0)');
  L.push('        return @{ success = $true; message = "Restore: $restoredCount arquivos"; files_backed_up = $restoredCount; size_mb = 0; backup_file_path = $p.backup_file_path; duration_ms = $durationMs }');
  L.push('    } catch {');
  L.push('        return @{ success = $false; message = $_.Exception.Message; files_backed_up = 0; size_mb = 0 }');
  L.push('    } finally {');
  L.push('        Remove-Item -Path $tempDir -Recurse -Force -ErrorAction SilentlyContinue');
  L.push('    }');
  L.push('}');
  L.push('');

  // Execute-VerifyTask
  L.push('# ============================================================');
  L.push('# FUNCAO: Verificar integridade de backup');
  L.push('# ============================================================');
  L.push('function Execute-VerifyTask {');
  L.push('    param($Task)');
  L.push('    $p = $Task.parameters');
  L.push('    $tempDir = Join-Path $env:TEMP ("tecin_verify_" + [Guid]::NewGuid().ToString("N").Substring(0,8))');
  L.push('    New-Item -ItemType Directory -Path $tempDir -Force | Out-Null');
  L.push('    try {');
  L.push('        if ($p.backup_file_path.EndsWith(".json")) { return (Read-LocalSnapshot -Task $Task -TempDir $tempDir -VerifyOnly) }');
  L.push('        $downloadPath = Join-Path $tempDir "backup_verify"');
  L.push('        $downloaded = Invoke-S3Download -Endpoint $p.endpoint -Region $p.region -Bucket $p.bucket -AccessKey $p.access_key_id -SecretKey $p.secret_access_key -ObjectKey $p.backup_file_path -OutFile $downloadPath');
  L.push('        if (-not $downloaded) { return @{ success = $false; message = "Falha no download"; verified = $false } }');
  L.push('        $workFile = $downloadPath');
  L.push('        if ($p.encryption_enabled -and $p.encryption_password) {');
  L.push('            $aes = [System.Security.Cryptography.Aes]::Create()');
  L.push('            $aes.Mode = [System.Security.Cryptography.CipherMode]::CBC');
  L.push('            $aes.Padding = [System.Security.Cryptography.PaddingMode]::PKCS7');
  L.push('            $aes.KeySize = 256');
  L.push('            $aes.Key = [System.Security.Cryptography.SHA256]::Create().ComputeHash([System.Text.Encoding]::UTF8.GetBytes($p.encryption_password))');
  L.push('            $sourceStream = [System.IO.File]::OpenRead($downloadPath)');
  L.push('            $iv = New-Object byte[] 16');
  L.push('            if ($sourceStream.Read($iv, 0, 16) -ne 16) { throw "Backup criptografado inválido" }');
  L.push('            $aes.IV = $iv');
  L.push('            $zipPath = Join-Path $tempDir "backup_verified.zip"');
  L.push('            $destStream = [System.IO.File]::Create($zipPath)');
  L.push('            $cryptoStream = New-Object System.Security.Cryptography.CryptoStream($sourceStream, $aes.CreateDecryptor(), [System.Security.Cryptography.CryptoStreamMode]::Read)');
  L.push('            $cryptoStream.CopyTo($destStream)');
  L.push('            $cryptoStream.Dispose(); $sourceStream.Dispose(); $destStream.Dispose()');
  L.push('            $workFile = $zipPath; $aes.Dispose()');
  L.push('        }');
  L.push('        $testExtract = Join-Path $tempDir "test_extract"');
  L.push('        New-Item -ItemType Directory -Path $testExtract -Force | Out-Null');
  L.push('        Expand-Archive -Path $workFile -DestinationPath $testExtract -Force');
  L.push('        $fileCount = (Get-ChildItem -Path $testExtract -Recurse -File -ErrorAction SilentlyContinue).Count');
  L.push('        return @{ success = $true; message = "Backup integro: $fileCount arquivos"; verified = $true; files_backed_up = $fileCount }');
  L.push('    } catch {');
  L.push('        return @{ success = $false; message = "Backup corrompido: $($_.Exception.Message)"; verified = $false }');
  L.push('    } finally {');
  L.push('        Remove-Item -Path $tempDir -Recurse -Force -ErrorAction SilentlyContinue');
  L.push('    }');
  L.push('}');
  L.push('');

  // Execute-BaremetalTask
  L.push('# ============================================================');
  L.push('# FUNCAO: Backup bare-metal (wbadmin + VSS + upload)');
  L.push('# ============================================================');
  L.push('function Execute-BaremetalTask {');
  L.push('    param($Task)');
  L.push('    $p = $Task.parameters');
  L.push('    $startTime = Get-Date');
  L.push('    $tempDir = Join-Path $env:TEMP ("tecin_baremetal_" + [Guid]::NewGuid().ToString("N").Substring(0,8))');
  L.push('    New-Item -ItemType Directory -Path $tempDir -Force | Out-Null');
  L.push('    try {');
  L.push('        $wbArgs = @("start", "backup", "-backupTarget:$tempDir", "-allCritical", "-vssFull", "-quiet")');
  L.push('        $wbProc = Start-Process -FilePath "wbadmin.exe" -ArgumentList $wbArgs -Wait -PassThru -WindowStyle Hidden -ErrorAction SilentlyContinue');
  L.push('        if (-not $wbProc -or $wbProc.ExitCode -ne 0) { return @{ success = $false; message = "wbadmin falhou"; files_backed_up = 0; size_mb = 0 } }');
  L.push('        $vhdFiles = Get-ChildItem -Path $tempDir -Recurse -Include "*.vhd","*.vhdx" -ErrorAction SilentlyContinue');
  L.push('        $allFiles = Get-ChildItem -Path $tempDir -Recurse -File -ErrorAction SilentlyContinue');
  L.push('        $fileCount = $allFiles.Count');
  L.push('        if ($fileCount -eq 0) { return @{ success = $false; message = "Nenhum arquivo gerado"; files_backed_up = 0; size_mb = 0 } }');
  L.push('        if ($Task.task_type -in @("backup_full", "backup_incremental") -and ($p.storage_type -eq "s3_compatible" -or $p.storage_type -eq "tecin_managed")) { return (Publish-LocalSnapshot -Task $Task -StagingDir $stagingDir -TempDir $tempDir) }');
  L.push('        $timestamp = (Get-Date).ToString("yyyyMMdd_HHmmss")');
  L.push('        $zipName = "${env:COMPUTERNAME}_baremetal_${timestamp}.zip"');
  L.push('        $zipPath = Join-Path $tempDir $zipName');
  L.push('        Compress-Archive -Path (Join-Path $tempDir "*") -DestinationPath $zipPath -CompressionLevel Optimal -Force');
  L.push('        $uploadFile = $zipPath');
  L.push('        $uploadName = $zipName');
  L.push('        if ($p.encryption_enabled -and $p.encryption_password) {');
  L.push('            $encName = [System.IO.Path]::ChangeExtension($zipName, ".enc")');
  L.push('            $encPath = Join-Path $tempDir $encName');
  L.push('            $aes = [System.Security.Cryptography.Aes]::Create()');
  L.push('            $aes.Mode = [System.Security.Cryptography.CipherMode]::CBC');
  L.push('            $aes.Padding = [System.Security.Cryptography.PaddingMode]::PKCS7');
  L.push('            $aes.KeySize = 256');
  L.push('            $aes.Key = [System.Security.Cryptography.SHA256]::Create().ComputeHash([System.Text.Encoding]::UTF8.GetBytes($p.encryption_password))');
  L.push('            $aes.GenerateIV()');
  L.push('            $sourceStream = [System.IO.File]::OpenRead($zipPath)');
  L.push('            $destStream = [System.IO.File]::Create($encPath)');
  L.push('            $destStream.Write($aes.IV, 0, $aes.IV.Length)');
  L.push('            $cryptoStream = New-Object System.Security.Cryptography.CryptoStream($destStream, $aes.CreateEncryptor(), [System.Security.Cryptography.CryptoStreamMode]::Write)');
  L.push('            Copy-BackupStream -InputStream $sourceStream -OutputStream $cryptoStream -Phase "encrypting" -Name $zipName -Total $sourceStream.Length');
  L.push('            $cryptoStream.FlushFinalBlock()');
  L.push('            $cryptoStream.Dispose(); $sourceStream.Dispose(); $destStream.Dispose()');
  L.push('            $uploadFile = $encPath; $uploadName = $encName; $aes.Dispose()');
  L.push('        }');
  L.push('        $sizeMb = [math]::Round((Get-Item $uploadFile).Length / 1MB, 2)');
  L.push('        $subfolder = ([string]$p.subfolder).Trim("/")');
  L.push('        $datePart = (Get-Date).ToString("yyyy-MM-dd")');
  L.push('        $objectKey = if ($subfolder) { "$subfolder/${env:COMPUTERNAME}/baremetal/$datePart/$uploadName" } else { "${env:COMPUTERNAME}/baremetal/$datePart/$uploadName" }');
  L.push('        $uploaded = Invoke-S3Upload -FilePath $uploadFile -Endpoint $p.endpoint -Region $p.region -Bucket $p.bucket -AccessKey $p.access_key_id -SecretKey $p.secret_access_key -ObjectKey $objectKey');
  L.push('        if (-not $uploaded) { return @{ success = $false; message = "Falha no upload baremetal"; files_backed_up = $fileCount; size_mb = $sizeMb } }');
  L.push('        $durationMs = [math]::Round(((Get-Date) - $startTime).TotalMilliseconds, 0)');
  L.push('        $volumesList = @(); if ($vhdFiles) { foreach ($vhd in $vhdFiles) { $volumesList += $vhd.Name } }');
  L.push('        return @{ success = $true; message = "Bare-metal: $fileCount arquivos, $sizeMb MB"; files_backed_up = $fileCount; size_mb = $sizeMb; backup_file_path = $objectKey; duration_ms = $durationMs; baremetal_volumes = $volumesList; baremetal_shadow_copy = "wbadmin" }');
  L.push('    } catch {');
  L.push('        return @{ success = $false; message = $_.Exception.Message; files_backed_up = 0; size_mb = 0 }');
  L.push('    } finally {');
  L.push('        Remove-Item -Path $tempDir -Recurse -Force -ErrorAction SilentlyContinue');
  L.push('    }');
  L.push('}');
  L.push('');

  // ============================================================
  // FUNCAO: Start-ProcessInUserSession
  // ============================================================
  L.push('# ============================================================');
  L.push('# FUNCAO: Lancar processo na sessao interativa do usuario (de SYSTEM)');
  L.push('# ============================================================');
  L.push('function Start-ProcessInUserSession {');
  L.push('    param([string]$Ps1Path)');
  L.push('    try {');
  L.push('        if (-not (Test-Path $Ps1Path)) { return $false }');
  L.push('        if (-not (Initialize-WTSInterop)) { return $false }');
  L.push('        # Coletar todos os sessionIds ativos: console + WTS enumerados');
  L.push('        $sessionIds = @()');
  L.push('        $consoleId = [WTSLaunch]::WTSGetActiveConsoleSessionId()');
  L.push('        if ($consoleId -ne 0xFFFFFFFF) { $sessionIds += $consoleId }');
  L.push('        try {');
  L.push('            $pSessions = [IntPtr]::Zero');
  L.push('            $count = 0');
  L.push('            if ([WTSLaunch]::WTSEnumerateSessions([IntPtr]::Zero, 0, 1, [ref]$pSessions, [ref]$count)) {');
  L.push('                $structSize = [System.Runtime.InteropServices.Marshal]::SizeOf([Type][WTSLaunch+WTS_SESSION_INFO])');
  L.push('                for ($i = 0; $i -lt $count; $i++) {');
  L.push('                    $sessPtr = [IntPtr]::Add($pSessions, $i * $structSize)');
  L.push('                    $sessionInfo = [System.Runtime.InteropServices.Marshal]::PtrToStructure($sessPtr, [Type][WTSLaunch+WTS_SESSION_INFO])');
  L.push('                    # State 0 = Active');
  L.push('                    if ($sessionInfo.State -eq 0 -and $sessionInfo.SessionId -ne 0) {');
  L.push('                        if ($sessionIds -notcontains $sessionInfo.SessionId) { $sessionIds += $sessionInfo.SessionId }');
  L.push('                    }');
  L.push('                }');
  L.push('                [WTSLaunch]::WTSFreeMemory($pSessions)');
  L.push('            }');
  L.push('        } catch { }');
  L.push('        $launched = $false');
  L.push('        foreach ($sid in $sessionIds) {');
  L.push('            try {');
  L.push('                $userToken = [IntPtr]::Zero');
  L.push('                if ([WTSLaunch]::WTSQueryUserToken($sid, [ref]$userToken)) {');
  L.push('                    $si = New-Object WTSLaunch+STARTUPINFO');
  L.push('                    $si.cb = [System.Runtime.InteropServices.Marshal]::SizeOf($si)');
  L.push('                    $si.lpDesktop = "winsta0\\default"');
  L.push('                    $si.dwFlags = 0x00000001');
  L.push('                    $si.wShowWindow = 0');
  L.push('                    $pi = New-Object WTSLaunch+PROCESS_INFORMATION');
  L.push('                    # Win11: usar wscript.exe + VBS launcher para evitar janela do Windows Terminal');
  L.push('                    $vbsPath = [System.IO.Path]::ChangeExtension($Ps1Path, ".vbs")');
  L.push('                    if (-not (Test-Path $vbsPath)) { Create-VbsLauncher -Ps1Path $Ps1Path -VbsPath $vbsPath }');
  L.push('                    $cmdLine = "wscript.exe `"$vbsPath`""');
  L.push('                    $ok = [WTSLaunch]::CreateProcessAsUser($userToken, $null, $cmdLine, [IntPtr]::Zero, [IntPtr]::Zero, $false, 0x08000000, [IntPtr]::Zero, "$env:WINDIR", [ref]$si, [ref]$pi)');
  L.push('                    if ($userToken -ne [IntPtr]::Zero) { [WTSLaunch]::CloseHandle($userToken) | Out-Null }');
  L.push('                    if ($pi.hProcess -ne [IntPtr]::Zero) { [WTSLaunch]::CloseHandle($pi.hProcess) | Out-Null }');
  L.push('                    if ($pi.hThread -ne [IntPtr]::Zero) { [WTSLaunch]::CloseHandle($pi.hThread) | Out-Null }');
  L.push('                    if ($ok) { $launched = $true }');
  L.push('                }');
  L.push('            } catch { }');
  L.push('        }');
  L.push('        return $launched');
  L.push('    } catch { return $false }');
  L.push('}');
  L.push('');

  // ============================================================
  // FUNCAO: Add-DefenderExclusion / Register-UninstallEntry
  // ============================================================
  L.push('# ============================================================');
  L.push('# FUNCAO: Adicionar exclusao do Windows Defender (reduz falso positivo)');
  L.push('# ============================================================');
  L.push('function Add-DefenderExclusion {');
  L.push('    try {');
  L.push('        $prefs = Get-MpPreference -ErrorAction SilentlyContinue');
  L.push('        if ($prefs) {');
  L.push('            $current = @($prefs.ExclusionPath)');
  L.push('            if ($current -notcontains $INSTALL_DIR) {');
  L.push('                Add-MpPreference -ExclusionPath $INSTALL_DIR -ErrorAction SilentlyContinue');
  L.push('                Add-MpPreference -ExclusionProcess "powershell.exe" -ErrorAction SilentlyContinue');
  L.push('            }');
  L.push('        }');
  L.push('    } catch { }');
  L.push('}');
  L.push('');
  L.push('# ============================================================');
  L.push('# FUNCAO: Registrar entrada de desinstalacao (legitimidade no Painel de Controle)');
  L.push('# ============================================================');
  L.push('function Register-UninstallEntry {');
  L.push('    try {');
  L.push('        $regPath = "HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\TECIN_MSP_Agente"');
  L.push('        New-Item -Path $regPath -Force -ErrorAction SilentlyContinue | Out-Null');
  L.push('        Set-ItemProperty -Path $regPath -Name "DisplayName" -Value "TEC.IN MSP - Agente de Inventario" -ErrorAction SilentlyContinue');
  L.push(`        Set-ItemProperty -Path $regPath -Name "DisplayVersion" -Value $AGENT_VERSION -ErrorAction SilentlyContinue`);
  L.push('        Set-ItemProperty -Path $regPath -Name "Publisher" -Value "TEC.IN MSP" -ErrorAction SilentlyContinue');
  L.push('        Set-ItemProperty -Path $regPath -Name "InstallDate" -Value (Get-Date).ToString("yyyyMMdd") -ErrorAction SilentlyContinue');
  L.push('        Set-ItemProperty -Path $regPath -Name "InstallLocation" -Value $INSTALL_DIR -ErrorAction SilentlyContinue');
  L.push('        Set-ItemProperty -Path $regPath -Name "NoModify" -Value 1 -Type DWord -ErrorAction SilentlyContinue');
  L.push('        Set-ItemProperty -Path $regPath -Name "NoRepair" -Value 1 -Type DWord -ErrorAction SilentlyContinue');
  L.push('        Set-ItemProperty -Path $regPath -Name "UninstallString" -Value "powershell.exe -ExecutionPolicy Bypass -File `"$SCRIPT_PATH`"" -ErrorAction SilentlyContinue');
  L.push('    } catch { }');
  L.push('}');
  L.push('');

  // ============================================================
  // FUNCAO: Create-VbsLauncher
  // ============================================================
  L.push('# ============================================================');
  L.push('# FUNCAO: Criar launcher VBS (oculta janela no Windows 11)');
  L.push('# ============================================================');
  L.push('function Create-VbsLauncher {');
  L.push('    param([string]$Ps1Path, [string]$VbsPath)');
  L.push('    $vbsContent = @"');
  L.push('Set WshShell = CreateObject("WScript.Shell")');
  L.push('WshShell.Run "powershell.exe -ExecutionPolicy Bypass -NonInteractive -WindowStyle Hidden -File ""$Ps1Path""", 0, False');
  L.push('"@');
  L.push('    Set-Content -Path $VbsPath -Value $vbsContent -Force -Encoding ASCII');
  L.push('}');
  L.push('');

  // ============================================================
  // FUNCAO: Do-AutoUpdate (simplificada - batch launcher limpo)
  // ============================================================
  L.push('# ============================================================');
  L.push('# FUNCAO: Registrar diagnostico local da atualizacao');
  L.push('# ============================================================');
  L.push('function Write-UpdateLog {');
  L.push('    param([string]$Message)');
  L.push('    try {');
  L.push('        if (-not (Test-Path $INSTALL_DIR)) { New-Item -ItemType Directory -Path $INSTALL_DIR -Force | Out-Null }');
  L.push('        $line = "[$((Get-Date).ToString(\'yyyy-MM-dd HH:mm:ss\'))] v$AGENT_VERSION $Message"');
  L.push('        Add-Content -Path (Join-Path $INSTALL_DIR "agent-update.log") -Value $line -Encoding UTF8');
  L.push('    } catch { }');
  L.push('}');
  L.push('');
  L.push('# ============================================================');
  L.push('# FUNCAO: Auto-update (baixa novo script, substitui, re-registra)');
  L.push('# ============================================================');
  L.push('function Do-AutoUpdate {');
  L.push('    param([switch]$Force)');
  L.push('    $updateMutex = $null');
  L.push('    $updateLockTaken = $false');
  L.push('    try {');
  L.push('        $updateMutex = New-Object System.Threading.Mutex($false, "Global\\TECIN_MSP_Agent_Update_Request_Mutex")');
  L.push('        $updateLockTaken = $updateMutex.WaitOne(0, $false)');
  L.push('        if (-not $updateLockTaken) { return $false }');
  L.push('        Write-UpdateLog "Atualizacao solicitada; iniciando download."');
  L.push('        # Throttle: 1 tentativa a cada 5 min (ignorado com -Force para atualizacao imediata)');
  L.push('        if (-not (Test-Path $INSTALL_DIR)) { New-Item -ItemType Directory -Path $INSTALL_DIR -Force | Out-Null }');
  L.push('        $updateMarker = Join-Path $INSTALL_DIR "agent-update.marker"');
  L.push('        if (-not $Force -and (Test-Path $updateMarker)) {');
  L.push('            $lastUpdate = (Get-Item $updateMarker).LastWriteTime');
  L.push('            if (((Get-Date) - $lastUpdate).TotalMinutes -lt 5) { return $false }');
  L.push('        }');
  L.push('        New-Item -Path $updateMarker -ItemType File -Force | Out-Null');
  L.push('        $updateBody = @{ client_id = $CLIENT_ID; agent_version = $AGENT_VERSION; hostname = $env:COMPUTERNAME } | ConvertTo-Json');
  L.push('        $updateBodyBytes = [System.Text.Encoding]::UTF8.GetBytes($updateBody)');
  L.push(`        $updateResp = Invoke-RestMethod -Uri $URL_UPDATE -Method POST -ContentType "application/json; charset=utf-8" -Body $updateBodyBytes -Headers @{ "x-agent-secret" = $AGENT_SECRET } -TimeoutSec 60`);
  L.push('        if (-not $updateResp.success) { Write-UpdateLog "Resposta de atualizacao invalida."; return $false }');
  L.push('        $ps1Content = [string]$updateResp.payload');
  L.push('        if ([string]::IsNullOrWhiteSpace($ps1Content) -and $updateResp.script) {');
  L.push('            # Compatibilidade com servidores antigos: extrair o payload legado do BAT.');
  L.push('            $batContent = [string]$updateResp.script');
  L.push('            $marker = "# __TECIN_" + "PAYLOAD_START__"');
  L.push('            $markerIdx = $batContent.IndexOf($marker)');
  L.push('            if ($markerIdx -ge 0) { $ps1Content = $batContent.Substring($markerIdx + $marker.Length).TrimStart([char[]]@(13, 10)) }');
  L.push('        }');
  L.push('        if ([string]::IsNullOrWhiteSpace($ps1Content)) { Write-UpdateLog "Payload PowerShell ausente."; return $false }');
  L.push('        if ($updateResp.payload_sha256) {');
  L.push('            $sha = [System.Security.Cryptography.SHA256]::Create()');
  L.push('            try {');
  L.push('                $bytes = [Text.Encoding]::UTF8.GetBytes($ps1Content)');
  L.push('                $actualHash = ([BitConverter]::ToString($sha.ComputeHash($bytes))).Replace("-", "").ToLowerInvariant()');
  L.push('                if ($actualHash -ne ([string]$updateResp.payload_sha256).ToLowerInvariant()) { Write-UpdateLog "Hash do payload divergente."; return $false }');
  L.push('            } finally { $sha.Dispose() }');
  L.push('        }');
  L.push('        $updateToken = [Guid]::NewGuid().ToString("N")');
  L.push('        $nextScript = Join-Path $INSTALL_DIR ("agent_update_" + $updateToken + ".next")');
  L.push('        Set-Content -Path $nextScript -Value $ps1Content -Force -Encoding UTF8');
  L.push('        Write-UpdateLog ("Payload validado para v" + [string]$updateResp.version + "; iniciando instalador.")');
  L.push('        # Updater transparente em arquivo fixo: sem EncodedCommand e sem artefatos em TEMP.');
  L.push('        $currentPid = $PID');
  L.push('        $scriptPath = $SCRIPT_PATH');
  L.push('        $updaterScript = @"');
  L.push('`$ErrorActionPreference = "Stop"');
  L.push('[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12');
  L.push('`$updateLogPath = Join-Path "$INSTALL_DIR" "agent-update.log"');
  L.push('function Write-InstallLog([string]`$message) { try { Add-Content -Path `$updateLogPath -Value ("[" + (Get-Date).ToString("yyyy-MM-dd HH:mm:ss") + "] installer " + `$message) -Encoding UTF8 } catch { } }');
  L.push('`$installMutex = New-Object System.Threading.Mutex(`$false, "Global\\TECIN_MSP_Agent_Update_Install_Mutex")');
  L.push('`$installLockTaken = `$false');
  L.push('try {');
  L.push('`$installLockTaken = `$installMutex.WaitOne(60000, `$false)');
  L.push('if (-not `$installLockTaken) { Write-InstallLog "Nao foi possivel obter o mutex de instalacao."; exit 2 }');
  L.push('Write-InstallLog "Instalador iniciado; aguardando o processo anterior encerrar."');
  L.push('`$waited = 0');
  L.push('while (`$waited -lt 30) {');
  L.push('    try { `$p = Get-Process -Id $currentPid -ErrorAction Stop; Start-Sleep -Seconds 1; `$waited++ }');
  L.push('    catch { break }');
  L.push('}');
  L.push('Start-Sleep -Seconds 1');
  L.push('`$copied = `$false');
  L.push('`$lastCopyError = ""');
  L.push('for (`$i = 0; `$i -lt 30; `$i++) {');
  L.push('    try { Copy-Item -Path "$nextScript" -Destination "$scriptPath" -Force -ErrorAction Stop; `$copied = `$true; break }');
  L.push('    catch { `$lastCopyError = `$_.Exception.Message; Start-Sleep -Seconds 2 }');
  L.push('}');
  L.push('if (`$copied) {');
  L.push('    Remove-Item -Path "$nextScript" -Force -ErrorAction SilentlyContinue');
  L.push('    Write-InstallLog "Novo script copiado; registrando tarefas e confirmando inventario."');
  L.push('    # Executar diretamente preserva o caminho Program Files e evita uma segunda cadeia codificada.');
  L.push('    & "$scriptPath" -UpdateTasks');
  L.push('    if (`$LASTEXITCODE -eq 0) { Write-InstallLog "Nova versao ativada e inventario confirmado." }');
  L.push('    else { Write-InstallLog ("Nova versao retornou codigo " + `$LASTEXITCODE + ".") }');
  L.push('} else {');
  L.push('    Write-InstallLog ("Falha ao substituir o agente apos 30 tentativas: " + `$lastCopyError)');
  L.push('}');
  L.push('} catch {');
  L.push('    Write-InstallLog ("Falha inesperada do instalador: " + `$_.Exception.Message)');
  L.push('} finally {');
  L.push('    if (`$installLockTaken) { try { `$installMutex.ReleaseMutex() } catch { } }');
  L.push('    if (`$installMutex) { `$installMutex.Dispose() }');
  L.push('}');
  L.push('"@');
  L.push('        $updaterPath = Join-Path $INSTALL_DIR "agent-updater.ps1"');
  L.push('        Set-Content -Path $updaterPath -Value $updaterScript -Force -Encoding UTF8');
  L.push('        $updaterStart = New-Object System.Diagnostics.ProcessStartInfo');
  L.push('        $updaterStart.FileName = "$env:SystemRoot\\System32\\WindowsPowerShell\\v1.0\\powershell.exe"');
  L.push('        $updaterStart.Arguments = "-NoProfile -NonInteractive -ExecutionPolicy Bypass -File `"$updaterPath`""');
  L.push('        $updaterStart.UseShellExecute = $false');
  L.push('        $updaterStart.CreateNoWindow = $true');
  L.push('        $updaterProcess = [System.Diagnostics.Process]::Start($updaterStart)');
  L.push('        if (-not $updaterProcess) { Write-UpdateLog "Falha ao iniciar o processo instalador."; return $false }');
  L.push('        Write-UpdateLog ("Instalador iniciado com PID " + $updaterProcess.Id + ".")');
  L.push('        return $true');
  L.push('    } catch {');
  L.push('        Write-UpdateLog ("Falha antes da instalacao: " + $_.Exception.Message)');
  L.push('        return $false');
  L.push('    } finally {');
  L.push('        if ($updateLockTaken -and $updateMutex) { try { $updateMutex.ReleaseMutex() } catch { } }');
  L.push('        if ($updateMutex) { $updateMutex.Dispose() }');
  L.push('    }');
  L.push('}');
  L.push('');
  L.push('<# OLD_BATCH_CODE_BELOW');
  L.push('            "copy /y `\"$tempPs1`\" `\"$SCRIPT_PATH`"",');
  L.push('            "powershell.exe -ExecutionPolicy Bypass -NonInteractive -WindowStyle Hidden -File `\"$SCRIPT_PATH`\" -UpdateTasks",');
  L.push('            "schtasks /run /tn TECIN_MSP_Check_Refresh",');
  L.push('            "del `\"%~f0`\""');
  L.push('        )');
  L.push('        $currentPid = $PID');
  L.push('        $batContent2 = ($batLines -join "`r`n") -replace "%WPID%", $currentPid');
  L.push('        Set-Content -Path $tempBat -Value $batContent2 -Force -Encoding ASCII');
  L.push('        Start-Process -FilePath "cmd.exe" -ArgumentList "/c `"$tempBat`"" -WindowStyle Hidden');
  L.push('#>');

  // ============================================================
  // FUNCAO: Register-AllTasks
  // ============================================================
  L.push('# ============================================================');
  L.push('# FUNCAO: Registrar todas as tarefas agendadas');
  L.push('# ============================================================');
  L.push('function Register-AllTasks {');
  L.push('    if (-not (Test-Path $INSTALL_DIR)) { New-Item -ItemType Directory -Path $INSTALL_DIR -Force | Out-Null }');
  L.push('    # O agente nao cria exclusoes automaticas no antivirus. Binarios de producao devem ser assinados.');
  L.push('    Register-UninstallEntry');
  L.push('    # Matar processos antigos dos monitores para que os novos scripts entrem em vigor (excluir o proprio PID)');
  L.push('    try {');
  L.push('        $myPid = $PID');
  L.push('        $oldProcs = Get-CimInstance Win32_Process -Filter "Name=\'powershell.exe\' OR Name=\'wscript.exe\'" | Where-Object { $_.CommandLine -match "activity-monitor" -and $_.ProcessId -ne $myPid }');
  L.push('        foreach ($p in $oldProcs) { Stop-Process -Id $p.ProcessId -Force -ErrorAction SilentlyContinue }');
  L.push('    } catch { }');
  L.push('    Start-Sleep -Seconds 2');
  L.push('    # Copiar script atual para o diretorio de instalacao');
  L.push('    if ($global:TECIN_SELF_SOURCE) {');
  L.push('        Set-Content -Path $SCRIPT_PATH -Value $global:TECIN_SELF_SOURCE -Force -Encoding UTF8');
  L.push('    } elseif ($PSCommandPath -and (Test-Path $PSCommandPath)) {');
  L.push('        Copy-Item -Path $PSCommandPath -Destination $SCRIPT_PATH -Force -ErrorAction SilentlyContinue');
  L.push('    }');
  L.push('    $settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 15)');
  L.push('    # --- Tarefa 1: Inventario completo a cada 30 min ---');
  L.push('    $taskNameInv = "TECIN_MSP_Agente_Inventario"');
  L.push('    Unregister-ScheduledTask -TaskName $taskNameInv -Confirm:$false -ErrorAction SilentlyContinue');
  L.push('    $actionInv = New-ScheduledTaskAction -Execute "powershell.exe" -Argument "-ExecutionPolicy Bypass -NonInteractive -WindowStyle Hidden -File `"$SCRIPT_PATH`" -Silent"');
  L.push('    $principalInv = New-ScheduledTaskPrincipal -UserId "SYSTEM" -LogonType ServiceAccount -RunLevel Highest');
  L.push('    $trigger1Inv = New-ScheduledTaskTrigger -AtLogOn');
  L.push('    $trigger2Inv = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(2) -RepetitionInterval (New-TimeSpan -Minutes 30) -RepetitionDuration (New-TimeSpan -Days 3650)');
  L.push('    Register-ScheduledTask -TaskName $taskNameInv -Action $actionInv -Trigger @($trigger1Inv, $trigger2Inv) -Settings $settings -Principal $principalInv -Description "TEC.IN MSP - inventario a cada 30 min" -Force | Out-Null');
  L.push('    # --- Tarefa 2: Heartbeat (loop persistente 5s, watchdog 5 min) ---');
  L.push('    $taskNameHb = "TECIN_MSP_Check_Refresh"');
  L.push('    Unregister-ScheduledTask -TaskName $taskNameHb -Confirm:$false -ErrorAction SilentlyContinue');
  L.push('    $actionHb = New-ScheduledTaskAction -Execute "powershell.exe" -Argument "-ExecutionPolicy Bypass -NonInteractive -WindowStyle Hidden -File `"$SCRIPT_PATH`" -Heartbeat"');
  L.push('    $triggerHb1 = New-ScheduledTaskTrigger -AtStartup');
  L.push('    $triggerHb2 = New-ScheduledTaskTrigger -Once -At (Get-Date).AddSeconds(10) -RepetitionInterval (New-TimeSpan -Minutes 5) -RepetitionDuration (New-TimeSpan -Days 3650)');
  L.push('    $settingsHb = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Days 3650)');
  L.push('    $principalHb = New-ScheduledTaskPrincipal -UserId "SYSTEM" -LogonType ServiceAccount -RunLevel Highest');
  L.push('    Register-ScheduledTask -TaskName $taskNameHb -Action $actionHb -Trigger @($triggerHb1, $triggerHb2) -Settings $settingsHb -Principal $principalHb -Description "TEC.IN MSP - heartbeat (loop 5s)" -Force | Out-Null');
  L.push('    Start-ScheduledTask -TaskName $taskNameHb -ErrorAction SilentlyContinue');
  L.push('    if ((Get-ScheduledTask -TaskName $taskNameHb -ErrorAction SilentlyContinue).State -ne "Running") { schtasks /run /tn $taskNameHb 2>$null | Out-Null }');
  L.push('    # --- Tarefa 3: Monitor independente de cancelamento de backup ---');
  L.push('    $taskNameCancel = "TECIN_MSP_Backup_Cancel_Monitor"');
  L.push('    Unregister-ScheduledTask -TaskName $taskNameCancel -Confirm:$false -ErrorAction SilentlyContinue');
  L.push('    $actionCancel = New-ScheduledTaskAction -Execute "powershell.exe" -Argument "-ExecutionPolicy Bypass -NonInteractive -WindowStyle Hidden -File `"$SCRIPT_PATH`" -CancelMonitor"');
  L.push('    $triggerCancel1 = New-ScheduledTaskTrigger -AtStartup');
  L.push('    $triggerCancel2 = New-ScheduledTaskTrigger -Once -At (Get-Date).AddSeconds(15) -RepetitionInterval (New-TimeSpan -Minutes 5) -RepetitionDuration (New-TimeSpan -Days 3650)');
  L.push('    $settingsCancel = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Days 3650)');
  L.push('    Register-ScheduledTask -TaskName $taskNameCancel -Action $actionCancel -Trigger @($triggerCancel1, $triggerCancel2) -Settings $settingsCancel -Principal $principalHb -Description "TEC.IN MSP - cancelamento de backup" -Force | Out-Null');
  L.push('    Start-ScheduledTask -TaskName $taskNameCancel -ErrorAction SilentlyContinue');
  L.push('    # --- Tarefa 4: Monitor de atividade (apps/sites/sessoes/screenshots) ---');
  L.push('    $activityScriptPath = Join-Path $INSTALL_DIR "activity-monitor.ps1"');
  L.push(`    $activityB64 = "${activityMonitorB64}"`);
  L.push('    [System.Text.Encoding]::UTF8.GetString([System.Convert]::FromBase64String($activityB64)) | Set-Content -Path $activityScriptPath -Force -Encoding UTF8');
  L.push('    $taskNameActivity = "TECIN_MSP_Activity_Monitor"');
  L.push('    Unregister-ScheduledTask -TaskName $taskNameActivity -Confirm:$false -ErrorAction SilentlyContinue');
  L.push('    $activityVbsPath = [System.IO.Path]::ChangeExtension($activityScriptPath, ".vbs")');
  L.push('    Create-VbsLauncher -Ps1Path $activityScriptPath -VbsPath $activityVbsPath');
  L.push('    $actionActivity = New-ScheduledTaskAction -Execute "wscript.exe" -Argument "`"$activityVbsPath`""');
  L.push('    $triggerActivity = New-ScheduledTaskTrigger -AtLogOn');
  L.push('    $settingsActivity = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Days 3650)');
  L.push('    # Usar usuario logado especifico (mais confiavel que BUILTIN\\Users em workstations)');
  L.push('    $loggedInUser = Get-LoggedInUser');
  L.push('    $activityUser = if ($loggedInUser) { $loggedInUser } else { "BUILTIN\\Users" }');
  L.push('    $principalActivity = New-ScheduledTaskPrincipal -UserId $activityUser -LogonType Interactive');
  L.push('    Register-ScheduledTask -TaskName $taskNameActivity -Action $actionActivity -Trigger $triggerActivity -Settings $settingsActivity -Principal $principalActivity -Description "TEC.IN MSP - monitor de atividade" -Force | Out-Null');
  L.push('    Start-ScheduledTask -TaskName $taskNameActivity -ErrorAction SilentlyContinue');
  L.push('    # --- Copiar VBS launcher para pasta de Startup de todos os usuarios ---');
  L.push('    $startupDir = "C:\\ProgramData\\Microsoft\\Windows\\Start Menu\\Programs\\Startup"');
  L.push('    if (-not (Test-Path $startupDir)) { New-Item -ItemType Directory -Path $startupDir -Force | Out-Null }');
  L.push('    $startupVbs = Join-Path $startupDir "TECIN-MSP-Activity.vbs"');
  L.push('    Create-VbsLauncher -Ps1Path $activityScriptPath -VbsPath $startupVbs');
  L.push('}');
  L.push('');

  // ============================================================
  // MODO: -UpdateTasks (auto-update remoto)
  // ============================================================
  L.push('# ============================================================');
  L.push('# MODO: -UpdateTasks (auto-update remoto)');
  L.push('# ============================================================');
  L.push('if ($UpdateTasks) {');
  L.push('    Register-AllTasks');
  L.push('    $asset = Collect-Inventory');
  L.push('    Send-Inventory -AssetData $asset | Out-Null');
  L.push('    exit');
  L.push('}');
  L.push('');

  // ============================================================
  // MODO: -Silent (inventario agendado)
  // ============================================================
  L.push('# ============================================================');
  L.push('# MODO: -Silent (coletar e enviar inventario)');
  L.push('# ============================================================');
  L.push('if ($Silent) {');
  L.push('    # Se rodando de arquivo temporario (auto-update), garantir instalacao');
  L.push('    if ($PSCommandPath -and $PSCommandPath -ne $SCRIPT_PATH -and -not (Test-Path $SCRIPT_PATH)) {');
  L.push('        Register-AllTasks');
  L.push('    }');
  L.push('    # Backup auto-update: verificar versao mesmo no modo Silent (caso o heartbeat tenha caido)');
  L.push('    $checkBody = @{ hostname = $env:COMPUTERNAME; client_id = $CLIENT_ID; update_capable = $true } | ConvertTo-Json');
  L.push('    $checkBodyBytes = [System.Text.Encoding]::UTF8.GetBytes($checkBody)');
  L.push('    try {');
  L.push(`        $checkResp = Invoke-RestMethod -Uri $URL_CHECK -Method POST -ContentType "application/json; charset=utf-8" -Body $checkBodyBytes -TimeoutSec 15`);
  L.push('        if ($checkResp.force_update -eq $true) {');
  L.push('            $updateStarted = Do-AutoUpdate -Force');
  L.push('            if ($updateStarted) { exit }');
  L.push('        }');
  L.push('        if ($checkResp.latest_agent_version -and $checkResp.latest_agent_version -ne $AGENT_VERSION) {');
  L.push('            $updateStarted = Do-AutoUpdate');
  L.push('            if ($updateStarted) { exit }');
  L.push('        }');
  L.push('        # Auto-cura: se heartbeat parou, re-iniciar');
  L.push('        if ($checkResp.screenshot_requested) {');
  L.push('            try { Start-Process -FilePath "schtasks.exe" -ArgumentList "/run /tn TECIN_MSP_Check_Refresh" -WindowStyle Hidden -ErrorAction SilentlyContinue | Out-Null } catch { }');
  L.push('        }');
  L.push('    } catch { }');
  L.push('    $asset = Collect-Inventory');
  L.push('    Send-Inventory -AssetData $asset | Out-Null');
  L.push('    exit');
  L.push('}');
  L.push('');

  // ============================================================
  // MODO: -CancelMonitor (processo independente do backup)
  // ============================================================
  L.push('# ============================================================');
  L.push('# MODO: -CancelMonitor (interrompe o heartbeat que executa o backup)');
  L.push('# ============================================================');
  L.push('if ($CancelMonitor) {');
  L.push('    $cancelMutex = New-Object System.Threading.Mutex($false, "TECIN_MSP_Backup_Cancel_Mutex")');
  L.push('    if (-not $cancelMutex.WaitOne(0, $false)) { exit }');
  L.push('    while ($true) {');
  L.push('        try {');
  L.push('            $pollPayload = @{ action = "poll"; hostname = $env:COMPUTERNAME; client_id = $CLIENT_ID } | ConvertTo-Json -Depth 4');
  L.push('            $pollBytes = [System.Text.Encoding]::UTF8.GetBytes($pollPayload)');
  L.push('            $cancelResponse = Invoke-RestMethod -Uri $URL_BACKUP_CANCELLATION -Method POST -ContentType "application/json; charset=utf-8" -Body $pollBytes -Headers @{ "x-agent-secret" = $AGENT_SECRET } -TimeoutSec 15');
  L.push('            if ($cancelResponse.success -and $cancelResponse.tasks -and $cancelResponse.tasks.Count -gt 0) {');
  L.push('                $heartbeatProcesses = @(Get-CimInstance Win32_Process -Filter "Name=\'powershell.exe\'" -ErrorAction SilentlyContinue | Where-Object { $_.ProcessId -ne $PID -and $_.CommandLine -match "agente-tecin\\.ps1" -and $_.CommandLine -match "-Heartbeat" })');
  L.push('                foreach ($heartbeatProcess in $heartbeatProcesses) { Stop-Process -Id $heartbeatProcess.ProcessId -Force -ErrorAction SilentlyContinue }');
  L.push('                Start-Sleep -Seconds 2');
  L.push('                Get-ChildItem -Path $env:TEMP -Directory -Filter "tecin_backup_*" -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue');
  L.push('                $taskIds = @($cancelResponse.tasks | ForEach-Object { $_.id })');
  L.push('                $confirmPayload = @{ action = "confirm"; hostname = $env:COMPUTERNAME; client_id = $CLIENT_ID; task_ids = $taskIds } | ConvertTo-Json -Depth 5');
  L.push('                $confirmBytes = [System.Text.Encoding]::UTF8.GetBytes($confirmPayload)');
  L.push('                Invoke-RestMethod -Uri $URL_BACKUP_CANCELLATION -Method POST -ContentType "application/json; charset=utf-8" -Body $confirmBytes -Headers @{ "x-agent-secret" = $AGENT_SECRET } -TimeoutSec 15 | Out-Null');
  L.push('                Start-Sleep -Seconds 1');
  L.push('                Start-ScheduledTask -TaskName "TECIN_MSP_Check_Refresh" -ErrorAction SilentlyContinue');
  L.push('            }');
  L.push('        } catch { }');
  L.push('        Start-Sleep -Seconds 3');
  L.push('    }');
  L.push('}');
  L.push('');

  // ============================================================
  // MODO: -Heartbeat (loop persistente a cada 5s)
  // ============================================================
  L.push('# ============================================================');
  L.push('# MODO: -Heartbeat (loop persistente a cada 5s)');
  L.push('# ============================================================');
  L.push('if ($Heartbeat) {');
  L.push('    $hbMutex = New-Object System.Threading.Mutex($false, "TECIN_MSP_Heartbeat_Mutex")');
  L.push('    if (-not $hbMutex.WaitOne(0, $false)) { exit }');
  L.push('    $hbCounter = 0');
  L.push('    $lastSessionUser = ""');
  L.push('    $lastInteractiveUsersKey = ""');
  L.push('    $sessionCheckCounter = 0');
  L.push('    while ($true) {');
  L.push('    $hbCounter++');
  L.push('    $checkPayload = @{ hostname = $env:COMPUTERNAME; client_id = $CLIENT_ID; update_capable = $true }');
  L.push('    if (($hbCounter % 12) -eq 0) {');
  L.push('        try {');
  L.push('            $checkPayload.cpu_usage_pct = [math]::Round((Get-CimInstance Win32_Processor | Measure-Object -Property LoadPercentage -Average).Average, 0)');
  L.push('            $osMemory = Get-CimInstance Win32_OperatingSystem');
  L.push('            if ($osMemory.TotalVisibleMemorySize -gt 0) { $checkPayload.memory_usage_pct = [math]::Round((($osMemory.TotalVisibleMemorySize - $osMemory.FreePhysicalMemory) / $osMemory.TotalVisibleMemorySize) * 100, 0) }');
  L.push('            $checkPayload.performance_collected_at = (Get-Date).ToString("yyyy-MM-ddTHH:mm:ssZ")');
  L.push('        } catch { }');
  L.push('    }');
  L.push('    $checkBody = $checkPayload | ConvertTo-Json');
  L.push('    $checkBodyBytes = [System.Text.Encoding]::UTF8.GetBytes($checkBody)');
  L.push('    try {');
  L.push(`        $response = Invoke-RestMethod -Uri $URL_CHECK -Method POST -ContentType "application/json; charset=utf-8" -Body $checkBodyBytes -TimeoutSec 15`);
  L.push('    } catch {');
  L.push('        $response = $null');
  L.push('    }');
    L.push('    if ($response) {');
    L.push('        # Bloqueio de usuario por horario');
    L.push('        $interactiveUsers = @(Get-InteractiveUsers)');
    L.push('        foreach ($currentUser in $interactiveUsers) {');
    L.push('            try {');
    L.push('                $blockBody = @{ asset_id = $null; hostname = $env:COMPUTERNAME; client_id = $CLIENT_ID; windows_account = $currentUser; local_day = (Get-Date).DayOfWeek.ToString().ToLower(); local_time = (Get-Date).ToString("HH:mm") } | ConvertTo-Json');
    L.push('                $blockBodyBytes = [System.Text.Encoding]::UTF8.GetBytes($blockBody)');
    L.push('                $blockResp = Invoke-RestMethod -Uri $URL_CHECK_BLOCK -Method POST -ContentType "application/json; charset=utf-8" -Body $blockBodyBytes -Headers @{ "x-agent-secret" = $AGENT_SECRET } -TimeoutSec 10');
    L.push('                if ($blockResp.success -and $blockResp.should_block) {');
    L.push('                    $disconnected = Disconnect-InteractiveAccount -Account $currentUser');
    L.push('                    if ($disconnected) {');
    L.push('                        $blockLog = "[$((Get-Date).ToString(\'yyyy-MM-dd HH:mm:ss\'))] Conta desconectada por agendamento: $currentUser ($($blockResp.reason))"');
    L.push('                        Add-Content -Path (Join-Path $INSTALL_DIR "agent-block.log") -Value $blockLog -Encoding UTF8 -ErrorAction SilentlyContinue');
    L.push('                    }');
    L.push('                }');
    L.push('            } catch { }');
    L.push('        }');
    L.push('        # Auto-update: force_update ignora throttle mesmo se versao for igual');
    L.push('        if ($response.force_update -eq $true) {');
  L.push('            $updateStarted = Do-AutoUpdate -Force');
  L.push('            if ($updateStarted) { exit }');
  L.push('        }');
  L.push(`        if ($response.latest_agent_version -and $response.latest_agent_version -ne $AGENT_VERSION) {`);
  L.push('            $updateStarted = Do-AutoUpdate');
  L.push('            if ($updateStarted) { exit }');
  L.push('        }');
  L.push('        # Se screenshot solicitado, garantir que o monitor de atividade (com script atualizado) esteja rodando');
  L.push('        if ($response.screenshot_requested -and ($hbCounter % 6 -eq 0)) {');
  L.push('            try {');
  L.push('                # Matar instancia antiga do monitor de atividade para liberar o mutex');
  L.push('                $oldActProcs = Get-CimInstance Win32_Process -Filter "Name=\'powershell.exe\' OR Name=\'wscript.exe\'" | Where-Object { $_.CommandLine -match "activity-monitor" }');
  L.push('                foreach ($p in $oldActProcs) { Stop-Process -Id $p.ProcessId -Force -ErrorAction SilentlyContinue }');
  L.push('                Start-Sleep -Seconds 1');
  L.push('                $activityScriptPath = Join-Path $INSTALL_DIR "activity-monitor.ps1"');
  L.push('                if (Test-Path $activityScriptPath) { Start-ProcessInUserSession -Ps1Path $activityScriptPath | Out-Null }');
  L.push('                Start-Process -FilePath "schtasks.exe" -ArgumentList "/run /tn `"TECIN_MSP_Activity_Monitor`"" -WindowStyle Hidden -ErrorAction SilentlyContinue | Out-Null');
  L.push('            } catch { }');
  L.push('        }');
  L.push('        # Remocao');
  L.push('        if ($response.removal -eq $true) {');
  L.push('            $removeBody = @{ hostname = $env:COMPUTERNAME; client_id = $CLIENT_ID } | ConvertTo-Json');
  L.push('            $removeBodyBytes = [System.Text.Encoding]::UTF8.GetBytes($removeBody)');
  L.push(`            try { Invoke-RestMethod -Uri $URL_CONFIRM_REMOVAL -Method POST -ContentType "application/json; charset=utf-8" -Body $removeBodyBytes -Headers @{ "x-agent-secret" = $AGENT_SECRET } -TimeoutSec 15 } catch { }`);
  L.push('            Unregister-ScheduledTask -TaskName "TECIN_MSP_Agente_Inventario" -Confirm:$false -ErrorAction SilentlyContinue');
  L.push('            Unregister-ScheduledTask -TaskName "TECIN_MSP_Check_Refresh" -Confirm:$false -ErrorAction SilentlyContinue');
  L.push('            Unregister-ScheduledTask -TaskName "TECIN_MSP_Backup_Cancel_Monitor" -Confirm:$false -ErrorAction SilentlyContinue');
  L.push('            Unregister-ScheduledTask -TaskName "TECIN_MSP_Activity_Monitor" -Confirm:$false -ErrorAction SilentlyContinue');
  L.push('            Start-Process cmd.exe -ArgumentList \'/c timeout /t 3 & rmdir /s /q "C:\\Program Files\\TECIN-MSP"\' -WindowStyle Hidden');
  L.push('            exit');
  L.push('        }');
  L.push('        # Refresh do inventario');
  L.push('        if ($response.refresh -eq $true) {');
  L.push('            $asset = Collect-Inventory');
  L.push('            Send-Inventory -AssetData $asset | Out-Null');
  L.push('        }');
  L.push('    }');
  L.push('    # Executar tarefas remotas');
  L.push('    try {');
  L.push('        $taskBody = @{ hostname = $env:COMPUTERNAME; client_id = $CLIENT_ID } | ConvertTo-Json');
  L.push('        $taskBodyBytes = [System.Text.Encoding]::UTF8.GetBytes($taskBody)');
  L.push(`        $taskResp = Invoke-RestMethod -Uri $URL_TASK_POLL -Method POST -ContentType "application/json; charset=utf-8" -Body $taskBodyBytes -Headers @{ "x-agent-secret" = $AGENT_SECRET } -TimeoutSec 15`);
  L.push('        if ($taskResp.tasks -and $taskResp.tasks.Count -gt 0) {');
  L.push('            foreach ($task in $taskResp.tasks) {');
  L.push('                $taskResult = @{ success = $false; output = ""; message = "" }');
  L.push('                switch ($task.task_type) {');
  L.push('                    "list_processes" {');
  L.push('                        $procs = Get-Process | Sort-Object -Property WorkingSet -Descending | Select-Object -First 50 | ForEach-Object {');
  L.push('                            @{ name = $_.ProcessName; pid = $_.Id; cpu = [math]::Round($_.CPU, 1); memory_mb = [math]::Round($_.WorkingSet / 1MB, 0) }');
  L.push('                        }');
  L.push('                        $taskResult = @{ success = $true; processes = @($procs); output = "$($procs.Count) processos" }');
  L.push('                    }');
  L.push('                    "kill_process" {');
  L.push('                        $procName = $task.parameters.process_name; $procPid = $task.parameters.pid');
  L.push('                        if ($procPid) { Stop-Process -Id $procPid -Force -ErrorAction SilentlyContinue; $taskResult = @{ success = $true; message = "Processo $procName (PID: $procPid) encerrado" } }');
  L.push('                        elseif ($procName) { Stop-Process -Name $procName -Force -ErrorAction SilentlyContinue; $taskResult = @{ success = $true; message = "Processo(s) $procName encerrado(s)" } }');
  L.push('                        else { $taskResult = @{ success = $false; message = "Parametros insuficientes" } }');
  L.push('                    }');
  L.push('                    "list_services" {');
  L.push('                        $svcs = Get-Service | ForEach-Object { @{ name = $_.Name; display_name = $_.DisplayName; status = $_.Status.ToString(); start_type = $_.StartType.ToString() } }');
  L.push('                        $taskResult = @{ success = $true; services = @($svcs); output = "$($svcs.Count) servicos" }');
  L.push('                    }');
  L.push('                    "restart_service" {');
  L.push('                        $svcName = $task.parameters.service_name');
  L.push('                        if ($svcName) { Restart-Service -Name $svcName -Force -ErrorAction SilentlyContinue; $taskResult = @{ success = $true; message = "Servico $svcName reiniciado" } }');
  L.push('                        else { $taskResult = @{ success = $false; message = "Nome do servico nao fornecido" } }');
  L.push('                    }');
  L.push('                    "windows_update_scan" {');
  L.push('                        try {');
  L.push('                            $session = New-Object -ComObject Microsoft.Update.Session');
  L.push('                            $searcher = $session.CreateUpdateSearcher()');
  L.push('                            $searchResult = $searcher.Search("IsInstalled=0 and IsHidden=0 and Type=\'Software\'")');
  L.push('                            $updateDetails = @($searchResult.Updates | ForEach-Object {');
  L.push('                                @{ title = $_.Title; kb_articles = (@($_.KBArticleIDs) -join ", "); severity = $_.MsrcSeverity; status = $(if ($_.IsDownloaded) { "Baixada" } else { "Pendente" }) }');
  L.push('                            })');
  L.push('                            $systemInfo = New-Object -ComObject Microsoft.Update.SystemInfo');
  L.push('                            $rebootRequired = [bool]$systemInfo.RebootRequired');
  L.push('                            $scanOutput = ($updateDetails | ForEach-Object { "$($_.title)$(if ($_.kb_articles) { \' [KB:\' + $_.kb_articles + \']\' })" }) -join [Environment]::NewLine');
  L.push('                            $scanMessage = $(if ($updateDetails.Count -eq 0) { "Windows atualizado" } else { "$($updateDetails.Count) atualizacao(oes) pendente(s)" })');
  L.push('                            $taskResult = @{ success = $true; pending_count = $updateDetails.Count; updates = $updateDetails; reboot_required = $rebootRequired; output = $scanOutput; message = $scanMessage }');
  L.push('                        } catch { $taskResult = @{ success = $false; message = "Falha ao verificar o Windows Update: $($_.Exception.Message)" } }');
  L.push('                    }');
  L.push('                    "windows_update" {');
  L.push('                        try {');
  L.push('                            $session = New-Object -ComObject Microsoft.Update.Session');
  L.push('                            $searcher = $session.CreateUpdateSearcher()');
  L.push('                            $searchResult = $searcher.Search("IsInstalled=0 and IsHidden=0 and Type=\'Software\'")');
  L.push('                            if ($searchResult.Updates.Count -eq 0) {');
  L.push('                                $systemInfo = New-Object -ComObject Microsoft.Update.SystemInfo');
  L.push('                                $taskResult = @{ success = $true; pending_count = 0; installed_count = 0; failed_count = 0; reboot_required = [bool]$systemInfo.RebootRequired; message = "Windows ja esta atualizado" }');
  L.push('                            } else {');
  L.push('                                $downloadCollection = New-Object -ComObject Microsoft.Update.UpdateColl');
  L.push('                                foreach ($update in $searchResult.Updates) {');
  L.push('                                    if (-not $update.EulaAccepted) { try { $update.AcceptEula() } catch { } }');
  L.push('                                    $downloadCollection.Add($update) | Out-Null');
  L.push('                                }');
  L.push('                                $downloader = $session.CreateUpdateDownloader(); $downloader.Updates = $downloadCollection');
  L.push('                                $downloadResult = $downloader.Download()');
  L.push('                                $installCollection = New-Object -ComObject Microsoft.Update.UpdateColl');
  L.push('                                foreach ($update in $downloadCollection) { if ($update.IsDownloaded) { $installCollection.Add($update) | Out-Null } }');
  L.push('                                if ($installCollection.Count -eq 0) {');
  L.push('                                    $taskResult = @{ success = $false; pending_count = $downloadCollection.Count; installed_count = 0; failed_count = $downloadCollection.Count; message = "Nenhuma atualizacao foi baixada; instalacao cancelada" }');
  L.push('                                } else {');
  L.push('                                    $installer = $session.CreateUpdateInstaller(); $installer.Updates = $installCollection');
  L.push('                                    $installResult = $installer.Install()');
  L.push('                                    $installedCount = 0; $failedCount = 0; $installedDetails = @(); $resultLines = @()');
  L.push('                                    for ($i = 0; $i -lt $installCollection.Count; $i++) {');
  L.push('                                        $item = $installCollection.Item($i); $itemResult = $installResult.GetUpdateResult($i); $code = [int]$itemResult.ResultCode');
  L.push('                                        $statusText = switch ($code) { 2 { "Instalada" } 3 { "Instalada com avisos" } 4 { "Falhou" } 5 { "Cancelada" } default { "Nao concluida" } }');
  L.push('                                        if ($code -eq 2 -or $code -eq 3) { $installedCount++ } else { $failedCount++ }');
  L.push('                                        $installedDetails += @{ title = $item.Title; kb_articles = (@($item.KBArticleIDs) -join ", "); status = $statusText }');
  L.push('                                        $resultLines += "$statusText - $($item.Title)"');
  L.push('                                    }');
  L.push('                                    $systemInfo = New-Object -ComObject Microsoft.Update.SystemInfo');
  L.push('                                    $rebootRequired = [bool]($installResult.RebootRequired -or $systemInfo.RebootRequired)');
  L.push('                                    $installSuccess = ($failedCount -eq 0)');
  L.push('                                    $installMessage = "$installedCount instalada(s); $failedCount falha(s). Reinicializacao automatica nao executada."');
  L.push('                                    $taskResult = @{ success = $installSuccess; pending_count = [math]::Max(0, $searchResult.Updates.Count - $installedCount); installed_count = $installedCount; failed_count = $failedCount; reboot_required = $rebootRequired; updates = $installedDetails; output = ($resultLines -join [Environment]::NewLine); message = $installMessage }');
  L.push('                                }');
  L.push('                            }');
  L.push('                        } catch { $taskResult = @{ success = $false; message = "Falha ao instalar atualizacoes do Windows: $($_.Exception.Message)" } }');
  L.push('                    }');
  L.push('                    "software_update_scan" {');
  L.push('                        try {');
  L.push('                            $wingetPath = (Get-Command winget.exe -ErrorAction SilentlyContinue).Source');
  L.push('                            if (-not $wingetPath) { $wingetPath = Get-ChildItem "$env:ProgramFiles\\WindowsApps\\Microsoft.DesktopAppInstaller_*_x64__8wekyb3d8bbwe\\winget.exe" -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending | Select-Object -First 1 -ExpandProperty FullName }');
  L.push('                            if (-not $wingetPath -or -not (Test-Path $wingetPath)) { throw "WinGet nao esta disponivel para a conta SYSTEM. Instale ou atualize o App Installer neste equipamento." }');
  L.push('                            $wingetOutput = & $wingetPath upgrade --accept-source-agreements --disable-interactivity 2>&1 | Out-String');
  L.push('                            $wingetExitCode = $LASTEXITCODE');
  L.push('                            $taskResult = @{ success = ($wingetExitCode -eq 0); output = $wingetOutput; message = $(if ($wingetExitCode -eq 0) { "Verificacao de softwares concluida; confira a lista retornada" } else { "WinGet retornou codigo $wingetExitCode" }) }');
  L.push('                        } catch { $taskResult = @{ success = $false; message = "Falha ao verificar softwares: $($_.Exception.Message)" } }');
  L.push('                    }');
  L.push('                    "software_update_install" {');
  L.push('                        try {');
  L.push('                            $wingetPath = (Get-Command winget.exe -ErrorAction SilentlyContinue).Source');
  L.push('                            if (-not $wingetPath) { $wingetPath = Get-ChildItem "$env:ProgramFiles\\WindowsApps\\Microsoft.DesktopAppInstaller_*_x64__8wekyb3d8bbwe\\winget.exe" -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending | Select-Object -First 1 -ExpandProperty FullName }');
  L.push('                            if (-not $wingetPath -or -not (Test-Path $wingetPath)) { throw "WinGet nao esta disponivel para a conta SYSTEM. Instale ou atualize o App Installer neste equipamento." }');
  L.push('                            $wingetOutput = & $wingetPath upgrade --all --silent --accept-package-agreements --accept-source-agreements --disable-interactivity 2>&1 | Out-String');
  L.push('                            $wingetExitCode = $LASTEXITCODE');
  L.push('                            $systemInfo = New-Object -ComObject Microsoft.Update.SystemInfo');
  L.push('                            $taskResult = @{ success = ($wingetExitCode -eq 0); reboot_required = [bool]$systemInfo.RebootRequired; output = $wingetOutput; message = $(if ($wingetExitCode -eq 0) { "Atualizacao de softwares concluida. Reinicializacao automatica nao executada." } else { "WinGet retornou codigo $wingetExitCode" }) }');
  L.push('                        } catch { $taskResult = @{ success = $false; message = "Falha ao atualizar softwares: $($_.Exception.Message)" } }');
  L.push('                    }');
  L.push('                    "browse_folders" {');
  L.push('                        $targetPath = $task.parameters.path');
  L.push('                        if (-not $targetPath) {');
  L.push('                            $drives = @(Get-PSDrive -PSProvider FileSystem | ForEach-Object { @{ name = $_.Root; path = $_.Root; has_children = $true } })');
  L.push('                            $taskResult = @{ success = $true; folders = $drives; output = "$($drives.Count) drives" }');
  L.push('                        } else {');
  L.push('                            try {');
  L.push('                                $dirs = @(Get-ChildItem -Path $targetPath -Directory -ErrorAction SilentlyContinue | Sort-Object Name | ForEach-Object {');
  L.push('                                    $hasChildren = $false');
  L.push('                                    try { $hasChildren = @(Get-ChildItem -Path $_.FullName -Directory -ErrorAction SilentlyContinue).Count -gt 0 } catch {}');
  L.push('                                    @{ name = $_.Name; path = $_.FullName; has_children = $hasChildren }');
  L.push('                                })');
  L.push('                                $files = @(Get-ChildItem -Path $targetPath -File -ErrorAction SilentlyContinue | Sort-Object Name | ForEach-Object {');
  L.push('                                    @{ name = $_.Name; path = $_.FullName; size_bytes = [long]$_.Length; modified_at = $_.LastWriteTimeUtc.ToString("o") }');
  L.push('                                })');
  L.push('                                $taskResult = @{ success = $true; folders = $dirs; files = $files; output = "$($dirs.Count) pastas, $($files.Count) arquivos" }');
  L.push('                            } catch { $taskResult = @{ success = $false; message = $_.Exception.Message } }');
  L.push('                        }');
  L.push('                    }');
  L.push('                    "backup_full" { $taskResult = Execute-BackupTask -Task $task }');
  L.push('                    "backup_incremental" { $taskResult = Execute-BackupTask -Task $task }');
  L.push('                    "backup_restore" { $taskResult = Execute-RestoreTask -Task $task }');
  L.push('                    "backup_verify" { $taskResult = Execute-VerifyTask -Task $task }');
  L.push('                    "backup_baremetal" { $taskResult = Execute-BaremetalTask -Task $task }');
  L.push('                    "execute_cmd" {');
  L.push('                        $cmd = $task.parameters.command');
  L.push('                        if ($cmd) {');
  L.push('                            try {');
  L.push('                                $prevOutEnc = [Console]::OutputEncoding');
  L.push('                                try {');
  L.push('                                    $oemCP = [int](Get-ItemProperty "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Nls\\CodePage" -ErrorAction SilentlyContinue).OEMCodePage');
  L.push('                                    if ($oemCP -gt 0) { [Console]::OutputEncoding = [System.Text.Encoding]::GetEncoding($oemCP) }');
  L.push('                                } catch { }');
  L.push('                                $out = cmd.exe /d /s /c "$cmd 2>&1"');
  L.push('                                [Console]::OutputEncoding = $prevOutEnc');
  L.push('                                $exitCode = $LASTEXITCODE');
  L.push('                                $taskResult = @{ success = ($exitCode -eq 0); output = ($out | Out-String); message = $(if ($exitCode -eq 0) { "Comando executado" } else { "Comando retornou codigo $exitCode" }) }');
  L.push('                            } catch {');
  L.push('                                $taskResult = @{ success = $false; message = $_.Exception.Message }');
  L.push('                            }');
  L.push('                        } else {');
  L.push('                            $taskResult = @{ success = $false; message = "Comando nao fornecido" }');
  L.push('                        }');
  L.push('                    }');
  L.push('                    "power_command" {');
  L.push('                        $action = $task.parameters.power_action');
  L.push('                        try {');
  L.push('                            switch ($action) {');
  L.push('                                "shutdown" { shutdown.exe /s /t 30; $taskResult = @{ success = $true; message = "Desligamento agendado para 30s" } }');
  L.push('                                "restart" { shutdown.exe /r /t 30; $taskResult = @{ success = $true; message = "Reinicializacao agendada para 30s" } }');
  L.push('                                "lock" { $session = @(Get-InteractiveSessionRecords | Select-Object -First 1); if ($session.Count -gt 0) { & "$env:SystemRoot\\System32\\tsdiscon.exe" ([int]$session[0].session_id); $taskResult = @{ success = ($LASTEXITCODE -eq 0); message = "Estacao bloqueada" } } else { $taskResult = @{ success = $false; message = "Nenhuma sessao interativa ativa" } } }');
  L.push('                                default { $taskResult = @{ success = $false; message = "Acao de energia desconhecida: $action" } }');
  L.push('                            }');
  L.push('                        } catch {');
  L.push('                            $taskResult = @{ success = $false; message = $_.Exception.Message }');
  L.push('                        }');
  L.push('                    }');
  L.push('                    default { $taskResult = @{ success = $false; message = "Tipo desconhecido: $($task.task_type)" } }');
  L.push('                }');
  L.push('                try {');
  L.push('                    $submitBody = @{ task_id = $task.id; result = $taskResult } | ConvertTo-Json -Depth 6');
  L.push('                    $submitBodyBytes = [System.Text.Encoding]::UTF8.GetBytes($submitBody)');
  L.push(`                    Invoke-RestMethod -Uri $URL_TASK_SUBMIT -Method POST -ContentType "application/json; charset=utf-8" -Body $submitBodyBytes -Headers @{ "x-agent-secret" = $AGENT_SECRET } -TimeoutSec 30 | Out-Null`);
  L.push('                } catch { }');
  L.push('            }');
  L.push('        }');
  L.push('    } catch { }');
  L.push('    # Desinstalacoes podem bloquear por varios minutos; tarefas remotas sempre sao processadas primeiro.');
  L.push('    if ($response -and ($hbCounter % 12) -eq 0 -and $response.pending_uninstalls -and $response.pending_uninstalls.Count -gt 0) {');
  L.push('        $uninstallChanged = $false');
  L.push('        foreach ($progName in $response.pending_uninstalls) {');
  L.push('            $uninstallResult = Uninstall-Program -ProgramName $progName');
  L.push('            if ($uninstallResult.success) { $uninstallChanged = $true }');
  L.push('        }');
  L.push('        if ($uninstallChanged) {');
  L.push('            Start-Sleep -Seconds 2');
  L.push('            $asset = Collect-Inventory');
  L.push('            Send-Inventory -AssetData $asset | Out-Null');
  L.push('        }');
  L.push('    }');
  L.push('        # Poll de chat: buscar mensagens do admin e exibir como popup na sessao do usuario');
  L.push('        if ($hbCounter % 6 -eq 0) {');
  L.push('            try {');
  L.push('                $chatBody = @{ hostname = $env:COMPUTERNAME; client_id = $CLIENT_ID } | ConvertTo-Json');
  L.push('                $chatBytes = [System.Text.Encoding]::UTF8.GetBytes($chatBody)');
  L.push(`                $chatResp = Invoke-RestMethod -Uri $URL_CHAT_POLL -Method POST -ContentType "application/json; charset=utf-8" -Body $chatBytes -Headers @{ "x-agent-secret" = $AGENT_SECRET } -TimeoutSec 10`);
  L.push('                if ($chatResp.messages -and $chatResp.messages.Count -gt 0) {');
  L.push('                    $deliveredIds = @()');
  L.push('                    foreach ($msg in $chatResp.messages) {');
  L.push('                        Show-ChatPopup -MessageId $msg.id -Content $msg.content -AuthorName $msg.author_name');
  L.push('                        $deliveredIds += $msg.id');
  L.push('                        Start-Sleep -Seconds 1');
  L.push('                    }');
  L.push('                    # Confirmar entrega no heartbeat (nao depender do popup, que falha sem sessao interativa)');
  L.push('                    if ($deliveredIds.Count -gt 0) {');
  L.push('                        try {');
  L.push('                            $confirmBody = @{ message_ids = $deliveredIds } | ConvertTo-Json');
  L.push('                            $confirmBytes = [System.Text.Encoding]::UTF8.GetBytes($confirmBody)');
  L.push(`                            Invoke-RestMethod -Uri $URL_CHAT_CONFIRM -Method POST -ContentType "application/json; charset=utf-8" -Body $confirmBytes -Headers @{ "x-agent-secret" = $AGENT_SECRET } -TimeoutSec 15 | Out-Null`);
  L.push('                        } catch { }');
  L.push('                    }');
  L.push('                }');
  L.push('            } catch { }');
  L.push('        }');
  L.push('        # Session tracking: detectar mudancas de usuario logado');
  L.push('        $sessionCheckCounter++');
  L.push('        if ($sessionCheckCounter -ge 12) {');
  L.push('            $sessionCheckCounter = 0');
  L.push('            $currentUser = Get-LoggedInUser');
  L.push('            $detectedUsers = @(Get-InteractiveUsers)');
  L.push('            $detectedUsersKey = ($detectedUsers | Sort-Object) -join "|"');
  L.push('            if ($currentUser -ne $lastSessionUser) {');
  L.push('                $sessNow = (Get-Date).ToString("yyyy-MM-ddTHH:mm:ssZ")');
  L.push('                try {');
  L.push('                    if ($lastSessionUser) {');
  L.push('                        $closeBody = @{ hostname = $env:COMPUTERNAME; client_id = $CLIENT_ID; username = $lastSessionUser; session = @{ logout_time = $sessNow } } | ConvertTo-Json -Depth 3');
  L.push('                        $closeBodyBytes = [System.Text.Encoding]::UTF8.GetBytes($closeBody)');
  L.push('                        Invoke-RestMethod -Uri $URL_ACTIVITY -Method POST -ContentType "application/json; charset=utf-8" -Body $closeBodyBytes -TimeoutSec 15 | Out-Null');
  L.push('                    }');
  L.push('                    if ($currentUser) {');
  L.push('                        $startBody = @{ hostname = $env:COMPUTERNAME; client_id = $CLIENT_ID; username = $currentUser; session = @{ username = $currentUser; login_time = $sessNow } } | ConvertTo-Json -Depth 3');
  L.push('                        $startBodyBytes = [System.Text.Encoding]::UTF8.GetBytes($startBody)');
  L.push('                        Invoke-RestMethod -Uri $URL_ACTIVITY -Method POST -ContentType "application/json; charset=utf-8" -Body $startBodyBytes -TimeoutSec 15 | Out-Null');
  L.push('                    }');
  L.push('                    $lastSessionUser = $currentUser');
  L.push('                } catch { }');
  L.push('            }');
  L.push('            # Atualizar o inventario assim que uma sessao entrar ou sair');
  L.push('            if ($detectedUsersKey -ne $lastInteractiveUsersKey) {');
  L.push('                try {');
  L.push('                    $sessionAsset = Collect-Inventory');
  L.push('                    $sessionInventoryResult = Send-Inventory -AssetData $sessionAsset');
  L.push('                    if ($sessionInventoryResult -and $sessionInventoryResult.success) { $lastInteractiveUsersKey = $detectedUsersKey }');
  L.push('                } catch { }');
  L.push('            }');
  L.push('        }');
  L.push('        # Health check: garantir scripts/launchers e iniciar monitores na sessao do usuario');
  L.push('        if ($hbCounter % 12 -eq 0) {');
  L.push('            try {');
  L.push('                $startupDir = "C:\\ProgramData\\Microsoft\\Windows\\Start Menu\\Programs\\Startup"');
  L.push('                $startupActivityVbs = Join-Path $startupDir "TECIN-MSP-Activity.vbs"');
  L.push('                $activityScriptPath = Join-Path $INSTALL_DIR "activity-monitor.ps1"');
  L.push('                if ((-not (Test-Path $startupActivityVbs)) -or (-not (Test-Path $activityScriptPath))) {');
  L.push('                    Register-AllTasks');
  L.push('                }');
  L.push('                # Verificar se o monitor de atividade esta rodando');
  L.push('                $actRunning = $false');
  L.push('                try {');
  L.push('                    $wscriptProcs = Get-CimInstance Win32_Process -Filter "Name=\'wscript.exe\'" | Where-Object { $_.CommandLine -match "activity" -or $_.CommandLine -match "TECIN-MSP-Activity" }');
  L.push('                    if ($wscriptProcs) { $actRunning = $true }');
  L.push('                } catch { }');
  L.push('                if (-not $actRunning) {');
  L.push('                    try {');
  L.push('                        $psProcs = Get-CimInstance Win32_Process -Filter "Name=\'powershell.exe\'" | Where-Object { $_.CommandLine -match "activity-monitor" }');
  L.push('                        if ($psProcs) { $actRunning = $true }');
  L.push('                    } catch { }');
  L.push('                }');
  L.push('                if (-not $actRunning) {');
  L.push('                    # Metodo primario: CreateProcessAsUser (lanca PowerShell direto na sessao do usuario)');
  L.push('                    if (Test-Path $activityScriptPath) { Start-ProcessInUserSession -Ps1Path $activityScriptPath | Out-Null }');
  L.push('                    # Metodo alternativo: schtasks /run');
  L.push('                    Start-Process -FilePath "schtasks.exe" -ArgumentList "/run /tn `"TECIN_MSP_Activity_Monitor`"" -WindowStyle Hidden -ErrorAction SilentlyContinue | Out-Null');
  L.push('                }');
  L.push('            } catch { }');
  L.push('        }');
  L.push('        Start-Sleep -Seconds 5');
  L.push('    }');
  L.push('}');
  L.push('');

  // ============================================================
  // FUNCAO: Install-Agent
  // ============================================================
  L.push('# ============================================================');
  L.push('# FUNCAO: Instalar agente completo');
  L.push('# ============================================================');
  L.push('function Install-Agent {');
  L.push('    Write-Host ""');
  L.push('    Write-Host "========================================" -ForegroundColor Cyan');
  L.push('    Write-Host " TEC.IN MSP - Agente de Inventario" -ForegroundColor Cyan');
  L.push('    Write-Host "========================================" -ForegroundColor Cyan');
  L.push(`    Write-Host " Empresa: ${clientName}" -ForegroundColor White`);
  L.push('    Write-Host ""');
  L.push('    Write-Host "[1/3] Coletando informacoes do equipamento..." -ForegroundColor Yellow');
  L.push('    $asset = Collect-Inventory');
  L.push('    Write-Host "   Hostname: $($asset.hostname)" -ForegroundColor White');
  L.push('    Write-Host "   Tipo: $($asset.asset_type)" -ForegroundColor White');
  L.push('    Write-Host "   SO: $($asset.operating_system)" -ForegroundColor White');
  L.push('    Write-Host "   CPU: $($asset.cpu)" -ForegroundColor White');
  L.push('    Write-Host "   RAM: $($asset.ram)" -ForegroundColor White');
  L.push('    Write-Host "   Discos: $($asset.disks.Count) volumes" -ForegroundColor White');
  L.push('    Write-Host ""');
  L.push('    Write-Host "[2/3] Configurando acesso remoto AnyDesk..." -ForegroundColor Yellow');
  L.push('    $anydesk = Install-AnyDesk');
  L.push('    if ($anydesk.id) {');
  L.push('        $asset.anydesk_id = $anydesk.id');
  L.push('        $asset.anydesk_password = $anydesk.password');
  L.push('        Write-Host "   AnyDesk ID: $($anydesk.id)" -ForegroundColor White');
  L.push('    } else {');
  L.push('        Write-Host "   AnyDesk nao disponivel" -ForegroundColor Yellow');
  L.push('    }');
  L.push('    Write-Host ""');
  L.push('    Write-Host "[3/3] Enviando inventario e instalando agente..." -ForegroundColor Yellow');
  L.push('    $result = Send-Inventory -AssetData $asset');
  L.push('    if ($result -and $result.success) {');
  L.push('        Write-Host "   Inventario enviado!" -ForegroundColor Green');
  L.push('    } else {');
  L.push('        Write-Host "   Aviso: nao foi possivel enviar agora (tentara novamente)." -ForegroundColor Yellow');
  L.push('    }');
  L.push('    # A exclusao automatica do Defender foi desativada. Os binarios de producao devem ser assinados.');
  L.push('    Register-UninstallEntry');
  L.push('    Register-AllTasks');
  L.push('    Write-Host ""');
  L.push('    Write-Host "========================================" -ForegroundColor Cyan');
  L.push('    Write-Host " Instalacao concluida!" -ForegroundColor Green');
  L.push('    Write-Host "========================================" -ForegroundColor Cyan');
  L.push('    Write-Host ""');
  L.push('    Write-Host " O agente esta rodando em segundo plano." -ForegroundColor White');
  L.push('    Write-Host " Os dados aparecerao automaticamente no painel." -ForegroundColor White');
  L.push('    Write-Host ""');
  L.push('    Add-Type -AssemblyName System.Windows.Forms');
  L.push('    [System.Windows.Forms.MessageBox]::Show("Agente instalado com sucesso! Os dados do equipamento aparecerao automaticamente no painel da TEC.IN MSP.", "TEC.IN MSP - Instalacao Concluida")');
  L.push('}');
  L.push('');

  // ============================================================
  // FUNCAO: Update-Agent
  // ============================================================
  L.push('# ============================================================');
  L.push('# FUNCAO: Atualizar dados do inventario');
  L.push('# ============================================================');
  L.push('function Update-Agent {');
  L.push('    Add-Type -AssemblyName System.Windows.Forms');
  L.push('    Write-Host ""');
  L.push('    Write-Host "[1/2] Coletando informacoes..." -ForegroundColor Yellow');
  L.push('    $asset = Collect-Inventory');
  L.push('    Write-Host "[2/2] Enviando dados..." -ForegroundColor Yellow');
  L.push('    $result = Send-Inventory -AssetData $asset');
  L.push('    if ($result -and $result.success) {');
  L.push('        Write-Host "   Dados atualizados!" -ForegroundColor Green');
  L.push('        [System.Windows.Forms.MessageBox]::Show("Dados atualizados com sucesso!", "TEC.IN MSP")');
  L.push('    } else {');
  L.push('        Write-Host "   Erro ao enviar." -ForegroundColor Red');
  L.push('        [System.Windows.Forms.MessageBox]::Show("Erro ao enviar. Verifique a internet.", "TEC.IN MSP")');
  L.push('    }');
  L.push('}');
  L.push('');

  // ============================================================
  // FUNCAO: Remove-Agent
  // ============================================================
  L.push('# ============================================================');
  L.push('# FUNCAO: Remover agente');
  L.push('# ============================================================');
  L.push('function Remove-Agent {');
  L.push('    Add-Type -AssemblyName System.Windows.Forms');
  L.push('    $confirm = [System.Windows.Forms.MessageBox]::Show("Remover o agente TEC.IN MSP?", "Confirmar", [System.Windows.Forms.MessageBoxButtons]::YesNo, [System.Windows.Forms.MessageBoxIcon]::Question)');
  L.push('    if ($confirm -ne [System.Windows.Forms.DialogResult]::Yes) { return }');
  L.push('    $removeBody = @{ hostname = $env:COMPUTERNAME; client_id = $CLIENT_ID } | ConvertTo-Json');
  L.push(`    try { Invoke-RestMethod -Uri $URL_CONFIRM_REMOVAL -Method POST -ContentType "application/json" -Body $removeBody -Headers @{ "x-agent-secret" = $AGENT_SECRET } -TimeoutSec 15 } catch { }`);
  L.push('    Unregister-ScheduledTask -TaskName "TECIN_MSP_Agente_Inventario" -Confirm:$false -ErrorAction SilentlyContinue');
  L.push('    Unregister-ScheduledTask -TaskName "TECIN_MSP_Check_Refresh" -Confirm:$false -ErrorAction SilentlyContinue');
  L.push('    Unregister-ScheduledTask -TaskName "TECIN_MSP_Backup_Cancel_Monitor" -Confirm:$false -ErrorAction SilentlyContinue');
  L.push('    Unregister-ScheduledTask -TaskName "TECIN_MSP_Activity_Monitor" -Confirm:$false -ErrorAction SilentlyContinue');
  L.push('    Remove-Item "HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\TECIN_MSP_Agente" -Recurse -Force -ErrorAction SilentlyContinue');
  L.push('    Remove-Item "C:\\Program Files\\TECIN-MSP" -Recurse -Force -ErrorAction SilentlyContinue');
  L.push('    [System.Windows.Forms.MessageBox]::Show("Agente removido!", "TEC.IN MSP")');
  L.push('}');
  L.push('');

  // ============================================================
  // FUNCAO: Show-InstallerGUI
  // ============================================================
  L.push('# ============================================================');
  L.push('# FUNCAO: Mostrar interface de instalacao');
  L.push('# ============================================================');
  L.push('function Show-InstallerGUI {');
  L.push('    Add-Type -AssemblyName System.Windows.Forms');
  L.push('    Add-Type -AssemblyName System.Drawing');
  L.push('    $form = New-Object System.Windows.Forms.Form');
  L.push('    $form.Text = "TEC.IN MSP - Agente"');
  L.push('    $form.Size = New-Object System.Drawing.Size(440, 430)');
  L.push('    $form.StartPosition = "CenterScreen"');
  L.push('    $form.FormBorderStyle = "FixedDialog"');
  L.push('    $form.MaximizeBox = $false; $form.MinimizeBox = $false');
  L.push('    $form.BackColor = [System.Drawing.Color]::White');
  L.push('    $header = New-Object System.Windows.Forms.Panel');
  L.push('    $header.Location = New-Object System.Drawing.Point(0, 0)');
  L.push('    $header.Size = New-Object System.Drawing.Size(440, 80)');
  L.push('    $header.BackColor = [System.Drawing.Color]::FromArgb(230, 71, 41)');
  L.push('    $form.Controls.Add($header)');
  L.push('    $titleLabel = New-Object System.Windows.Forms.Label');
  L.push('    $titleLabel.Text = "TEC.IN MSP"');
  L.push('    $titleLabel.Font = New-Object System.Drawing.Font("Segoe UI", 18, [System.Drawing.FontStyle]::Bold)');
  L.push('    $titleLabel.Location = New-Object System.Drawing.Point(20, 12)');
  L.push('    $titleLabel.Size = New-Object System.Drawing.Size(400, 35)');
  L.push('    $titleLabel.ForeColor = [System.Drawing.Color]::White');
  L.push('    $header.Controls.Add($titleLabel)');
  L.push('    $subtitleLabel = New-Object System.Windows.Forms.Label');
  L.push(`    $subtitleLabel.Text = "Agente de Inventario - ${clientName}"`);
  L.push('    $subtitleLabel.Font = New-Object System.Drawing.Font("Segoe UI", 10)');
  L.push('    $subtitleLabel.Location = New-Object System.Drawing.Point(20, 48)');
  L.push('    $subtitleLabel.Size = New-Object System.Drawing.Size(400, 25)');
  L.push('    $subtitleLabel.ForeColor = [System.Drawing.Color]::FromArgb(255, 220, 210)');
  L.push('    $header.Controls.Add($subtitleLabel)');
  L.push('    $descLabel = New-Object System.Windows.Forms.Label');
  L.push('    $descLabel.Text = "Selecione uma opcao:"');
  L.push('    $descLabel.Font = New-Object System.Drawing.Font("Segoe UI", 11, [System.Drawing.FontStyle]::Bold)');
  L.push('    $descLabel.Location = New-Object System.Drawing.Point(20, 100)');
  L.push('    $descLabel.Size = New-Object System.Drawing.Size(400, 25)');
  L.push('    $descLabel.ForeColor = [System.Drawing.Color]::FromArgb(30, 58, 80)');
  L.push('    $form.Controls.Add($descLabel)');
  L.push('    $btnInstall = New-Object System.Windows.Forms.Button');
  L.push('    $btnInstall.Text = "Instalar Agente"');
  L.push('    $btnInstall.Location = New-Object System.Drawing.Point(20, 140)');
  L.push('    $btnInstall.Size = New-Object System.Drawing.Size(390, 55)');
  L.push('    $btnInstall.BackColor = [System.Drawing.Color]::FromArgb(230, 71, 41)');
  L.push('    $btnInstall.ForeColor = [System.Drawing.Color]::White');
  L.push('    $btnInstall.FlatStyle = "Flat"');
  L.push('    $btnInstall.Font = New-Object System.Drawing.Font("Segoe UI", 12, [System.Drawing.FontStyle]::Bold)');
  L.push('    $btnInstall.Add_Click({ $form.Tag = "install"; $form.Close() })');
  L.push('    $form.Controls.Add($btnInstall)');
  L.push('    $btnUpdate = New-Object System.Windows.Forms.Button');
  L.push('    $btnUpdate.Text = "Atualizar Dados"');
  L.push('    $btnUpdate.Location = New-Object System.Drawing.Point(20, 210)');
  L.push('    $btnUpdate.Size = New-Object System.Drawing.Size(390, 55)');
  L.push('    $btnUpdate.BackColor = [System.Drawing.Color]::FromArgb(30, 58, 80)');
  L.push('    $btnUpdate.ForeColor = [System.Drawing.Color]::White');
  L.push('    $btnUpdate.FlatStyle = "Flat"');
  L.push('    $btnUpdate.Font = New-Object System.Drawing.Font("Segoe UI", 12, [System.Drawing.FontStyle]::Bold)');
  L.push('    $btnUpdate.Add_Click({ $form.Tag = "update"; $form.Close() })');
  L.push('    $form.Controls.Add($btnUpdate)');
  L.push('    $btnRemove = New-Object System.Windows.Forms.Button');
  L.push('    $btnRemove.Text = "Remover Agente"');
  L.push('    $btnRemove.Location = New-Object System.Drawing.Point(20, 280)');
  L.push('    $btnRemove.Size = New-Object System.Drawing.Size(390, 55)');
  L.push('    $btnRemove.BackColor = [System.Drawing.Color]::White');
  L.push('    $btnRemove.ForeColor = [System.Drawing.Color]::FromArgb(200, 50, 50)');
  L.push('    $btnRemove.FlatStyle = "Flat"');
  L.push('    $btnRemove.Font = New-Object System.Drawing.Font("Segoe UI", 12)');
  L.push('    $btnRemove.Add_Click({ $form.Tag = "remove"; $form.Close() })');
  L.push('    $form.Controls.Add($btnRemove)');
  L.push('    $btnClose = New-Object System.Windows.Forms.Button');
  L.push('    $btnClose.Text = "Sair"');
  L.push('    $btnClose.Location = New-Object System.Drawing.Point(20, 350)');
  L.push('    $btnClose.Size = New-Object System.Drawing.Size(390, 30)');
  L.push('    $btnClose.FlatStyle = "Flat"');
  L.push('    $btnClose.Font = New-Object System.Drawing.Font("Segoe UI", 9)');
  L.push('    $btnClose.Add_Click({ $form.Close() })');
  L.push('    $form.Controls.Add($btnClose)');
  L.push('    $form.ShowDialog() | Out-Null');
  L.push('    switch ($form.Tag) {');
  L.push('        "install" { Install-Agent }');
  L.push('        "update" { Update-Agent }');
  L.push('        "remove" { Remove-Agent }');
  L.push('    }');
  L.push('}');
  L.push('');

  // ============================================================
  // Executar interface de instalacao
  // ============================================================
  L.push('# ============================================================');
  L.push('# Executar interface de instalacao');
  L.push('# ============================================================');
  L.push('Show-InstallerGUI');

  return L.join('\n');
}

function buildActivityMonitorBase64(clientId, submitUrl, checkUrl) {
  const lines = [
    '# TEC.IN MSP - Monitor de Atividade v4.10.6',
    '$ErrorActionPreference = "SilentlyContinue"',
    '[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12',
    '',
    `Add-Type -AssemblyName System.Windows.Forms`,
    `Add-Type -AssemblyName System.Drawing`,
    '',
    `$submitUrl = "${submitUrl}"`,
    `$checkUrl = "${checkUrl}"`,
    '$hostname = $env:COMPUTERNAME',
    `$clientId = "${clientId}"`,
    '',
    '# Sair se rodando como SYSTEM (session 0) - libera o mutex para a instancia do usuario',
    '$currentIdentity = [Security.Principal.WindowsIdentity]::GetCurrent()',
    'if ($currentIdentity.User.Value -eq "S-1-5-18") { exit }',
    '$mutex = New-Object System.Threading.Mutex($false, "TECIN_MSP_ActivityMonitor_Mutex")',
    'if (-not $mutex.WaitOne(0, $false)) { exit }',
    '',
    'Add-Type @"',
    'using System;',
    'using System.Runtime.InteropServices;',
    'public class Win32 {',
    '    [DllImport("user32.dll")]',
    '    public static extern IntPtr GetForegroundWindow();',
    '    [DllImport("user32.dll", CharSet = CharSet.Auto)]',
    '    public static extern int GetWindowText(IntPtr hWnd, System.Text.StringBuilder text, int count);',
    '    [DllImport("user32.dll")]',
    '    public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);',
    '}',
    '"@',
    '',
    '$browserProcs = @("chrome","firefox","msedge","opera","iexplore","brave")',
    '$username = $env:USERNAME',
    '$sessionStart = Get-Date',
    '$activities = @()',
    '$lastApp = ""; $lastTitle = ""; $lastCategory = ""',
    '$activityStart = Get-Date',
    '$uploadCounter = 0',
    '',
    'try {',
    '    $sessionBody = @{',
    '        hostname = $hostname; client_id = $clientId; username = $username;',
    '        session = @{ username = $username; login_time = $sessionStart.ToString("yyyy-MM-ddTHH:mm:ssZ") }',
    '    } | ConvertTo-Json -Depth 3',
    '    $sessionBodyBytes = [System.Text.Encoding]::UTF8.GetBytes($sessionBody)',
    '    Invoke-RestMethod -Uri $submitUrl -Method POST -ContentType "application/json; charset=utf-8" -Body $sessionBodyBytes -TimeoutSec 15 | Out-Null',
    '} catch { }',
    '',
    'function Get-ActiveWindow {',
    '    $hwnd = [Win32]::GetForegroundWindow()',
    '    if ($hwnd -eq [IntPtr]::Zero) { return $null }',
    '    $sb = New-Object System.Text.StringBuilder(256)',
    '    [Win32]::GetWindowText($hwnd, $sb, 256) | Out-Null',
    '    $title = $sb.ToString()',
    '    $procId = 0',
    '    [Win32]::GetWindowThreadProcessId($hwnd, [ref]$procId) | Out-Null',
    '    $proc = Get-Process -Id $procId -ErrorAction SilentlyContinue',
    '    $procName = if ($proc) { $proc.ProcessName } else { "unknown" }',
    '    $category = "application"',
    '    if ($browserProcs -contains $procName.ToLower()) { $category = "website" }',
    '    return @{ title = $title; process = $procName; category = $category }',
    '}',
    '',
    'function Capture-Screenshot {',
    '    try {',
    '        $bounds = [System.Windows.Forms.SystemInformation]::VirtualScreen',
    '        $screenW = $bounds.Width',
    '        $screenH = $bounds.Height',
    '        $bmp = New-Object System.Drawing.Bitmap($screenW, $screenH)',
    '        $graphics = [System.Drawing.Graphics]::FromImage($bmp)',
    '        $graphics.CopyFromScreen($bounds.Left, $bounds.Top, 0, 0, $bmp.Size)',
    '        $tempFile = Join-Path $env:TEMP ("tecin_ss_" + [Guid]::NewGuid().ToString("N").Substring(0,8) + ".jpg")',
    '        $jpgEncoder = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq "image/jpeg" } | Select-Object -First 1',
    '        $encParams = New-Object System.Drawing.Imaging.EncoderParameters(1)',
    '        $encParams.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter([System.Drawing.Imaging.Encoder]::Quality, 70L)',
    '        $bmp.Save($tempFile, $jpgEncoder, $encParams)',
    '        $graphics.Dispose(); $bmp.Dispose()',
    '        return $tempFile',
    '    } catch { return $null }',
    '}',
    '',
    'while ($true) {',
    '    $now = Get-Date',
    '    # Verificar screenshot solicitado (a cada iteracao = 10s)',
    '    try {',
    '        $checkBody = @{ hostname = $hostname; client_id = $clientId; update_capable = $false } | ConvertTo-Json',
    '        $checkResp = Invoke-RestMethod -Uri $checkUrl -Method POST -ContentType "application/json" -Body $checkBody -TimeoutSec 10',
    '        if ($checkResp.screenshot_requested) {',
    '            $ssFile = Capture-Screenshot',
    '            if ($ssFile -and (Test-Path $ssFile)) {',
    '                try {',
    '                    $fileItem = Get-Item -Path $ssFile',
    '                    $boundary = "tecin_" + [Guid]::NewGuid().ToString("N")',
    '                    $LF = "`r`n"',
    '                    $ms = New-Object System.IO.MemoryStream',
    '                    foreach ($fld in @("hostname","client_id","username")) {',
    '                        $val = switch ($fld) { "hostname" {$hostname} "client_id" {$clientId} default {$username} }',
    '                        $part = "--$boundary$LF" + "Content-Disposition: form-data; name=`"$fld`"$LF$LF$val$LF"',
    '                        $bytes = [System.Text.Encoding]::UTF8.GetBytes($part)',
    '                        $ms.Write($bytes, 0, $bytes.Length)',
    '                    }',
    '                    $fileBytes = [System.IO.File]::ReadAllBytes($ssFile)',
    '                    $fileHeader = "--$boundary$LF" + "Content-Disposition: form-data; name=`"file`"; filename=`"$($fileItem.Name)`"$LF" + "Content-Type: image/jpeg$LF$LF"',
    '                    $hb = [System.Text.Encoding]::UTF8.GetBytes($fileHeader)',
    '                    $ms.Write($hb, 0, $hb.Length)',
    '                    $ms.Write($fileBytes, 0, $fileBytes.Length)',
    '                    $endBoundary = [System.Text.Encoding]::UTF8.GetBytes("$LF--$boundary--$LF")',
    '                    $ms.Write($endBoundary, 0, $endBoundary.Length)',
    '                    $bodyBytes = $ms.ToArray()',
    '                    $ms.Dispose()',
    '                    Invoke-RestMethod -Uri $submitUrl -Method POST -ContentType "multipart/form-data; boundary=$boundary" -Body $bodyBytes -TimeoutSec 60 | Out-Null',
    '                } catch { }',
    '                Remove-Item -Path $ssFile -Force -ErrorAction SilentlyContinue',
    '            }',
    '        }',
    '    } catch { }',
    '    # Capturar janela ativa',
    '    $active = Get-ActiveWindow',
    '    if ($active) {',
    '        if ($lastApp -and ($active.process -ne $lastApp -or $active.title -ne $lastTitle)) {',
    '            $dur = ($now - $activityStart).TotalSeconds',
    '            if ($dur -ge 1) {',
    '                $activities += @{ app_name = $lastApp; window_title = $lastTitle; category = $lastCategory; started_at = $activityStart.ToString("yyyy-MM-ddTHH:mm:ssZ"); ended_at = $now.ToString("yyyy-MM-ddTHH:mm:ssZ"); duration_seconds = [math]::Round($dur) }',
    '            }',
    '            $activityStart = $now',
    '        }',
    '        $lastApp = $active.process; $lastTitle = $active.title; $lastCategory = $active.category',
    '    }',
    '    # Upload de atividades (a cada 3 iteracoes = 30s)',
    '    $uploadCounter++',
    '    if ($uploadCounter -ge 3) {',
    '        $uploadCounter = 0',
    '        if ($lastApp) {',
    '            $dur = ($now - $activityStart).TotalSeconds',
    '            if ($dur -ge 1) {',
    '                $activities += @{ app_name = $lastApp; window_title = $lastTitle; category = $lastCategory; started_at = $activityStart.ToString("yyyy-MM-ddTHH:mm:ssZ"); ended_at = $now.ToString("yyyy-MM-ddTHH:mm:ssZ"); duration_seconds = [math]::Round($dur) }',
    '            }',
    '            $activityStart = $now',
    '        }',
    '        $aggregated = @{}',
    '        foreach ($a in $activities) {',
    '            $key = $a.app_name + "|" + $a.category',
    '            if (-not $aggregated[$key]) { $aggregated[$key] = @{ app_name = $a.app_name; window_title = $a.window_title; category = $a.category; started_at = $a.started_at; ended_at = $a.ended_at; duration_seconds = 0 } }',
    '            $aggregated[$key].duration_seconds += $a.duration_seconds',
    '            if ($a.ended_at -gt $aggregated[$key].ended_at) { $aggregated[$key].ended_at = $a.ended_at }',
    '        }',
    '        $aggList = @($aggregated.Values)',
    '        if ($aggList.Count -gt 0) {',
    '            try {',
    '                $body = @{ hostname = $hostname; client_id = $clientId; username = $username; activities = $aggList } | ConvertTo-Json -Depth 4',
    '                $bodyBytes = [System.Text.Encoding]::UTF8.GetBytes($body)',
    '                Invoke-RestMethod -Uri $submitUrl -Method POST -ContentType "application/json; charset=utf-8" -Body $bodyBytes -TimeoutSec 30 | Out-Null',
    '                $activities = @()',
    '            } catch { }',
    '        }',
    '    }',
    '    Start-Sleep -Seconds 10',
    '}',
  ];
  const content = lines.join('\r\n');
  const bytes = new TextEncoder().encode(content);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

