import { createClientFromRequest } from 'npm:@base44/sdk@0.8.41';

const DEMO_FLAG = { is_demo: true };
const PROD_FILTER = { is_demo: { $ne: true } };

const ENTITIES = ['Client', 'Asset', 'BackupJob', 'BackupHistory', 'SupportTicket', 'StorageConnection', 'SaaSSource', 'AgendaCard', 'MonitoringAlert', 'CredentialVault', 'AssetSession', 'AssetActivity', 'AssetScreenshot', 'PatrimonioItem'];

function rand(min: number, max: number) { return Math.floor(Math.random() * (max - min + 1)) + min; }
function pick<T>(arr: T[]): T { return arr[Math.floor(Math.random() * arr.length)]; }
function hoursAgo(h: number) { return new Date(Date.now() - h * 3600 * 1000).toISOString(); }
function minsAgo(m: number) { return new Date(Date.now() - m * 60 * 1000).toISOString(); }
function daysAhead(d: number, hour = 10) { const dt = new Date(); dt.setDate(dt.getDate() + d); dt.setHours(hour, 0, 0, 0); return dt.toISOString(); }

const FIRST_NAMES = ['João', 'Maria', 'Carlos', 'Ana', 'Pedro', 'Juliana', 'Ricardo', 'Fernanda', 'Bruno', 'Patricia', 'Marcelo', 'Camila', 'Lucas', 'Beatriz', 'Rafael', 'Wagner'];
const LAST_NAMES = ['Silva', 'Santos', 'Oliveira', 'Souza', 'Costa', 'Pereira', 'Almeida', 'Nunes', 'Ribeiro', 'Carvalho', 'Gomes', 'Martins', 'Massa', 'Ferreira'];

function personName() { return `${pick(FIRST_NAMES)} ${pick(LAST_NAMES)}`; }

function emailFromName(name: string, domain: string) {
  const parts = name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(' ');
  return `${parts[0]}.${parts[parts.length - 1]}@${domain}`;
}

const COMPANY_PREFIXES = ['Tech', 'Nexus', 'Vertex', 'Prime', 'Global', 'Alpha', 'Meta', 'Nova', 'Hyper', 'Core', 'Pro', 'Max'];
const COMPANY_SUFFIXES = ['Solutions', 'Systems', 'Tech', 'Digital', 'Services', 'Infra', 'Cloud', 'Hub', 'Data', 'Net'];
const COMPANY_TYPES = ['LTDA', 'SA', 'ME', 'EIRELI'];

function companyName() { return `${pick(COMPANY_PREFIXES)}${pick(COMPANY_SUFFIXES)} ${pick(COMPANY_TYPES)}`; }

const CITIES = [
  { city: 'São Paulo', region: 'SP', country: 'Brasil', lat: -23.55, lng: -46.63 },
  { city: 'Campinas', region: 'SP', country: 'Brasil', lat: -22.91, lng: -47.06 },
  { city: 'Rio de Janeiro', region: 'RJ', country: 'Brasil', lat: -22.91, lng: -43.17 },
  { city: 'Belo Horizonte', region: 'MG', country: 'Brasil', lat: -19.92, lng: -43.94 },
  { city: 'Curitiba', region: 'PR', country: 'Brasil', lat: -25.43, lng: -49.27 },
];

const ASSET_TYPES = ['Servidor', 'Workstation', 'Notebook', 'NAS', 'Switch', 'Firewall'];
const OS_OPTIONS = {
  'Servidor': ['Windows Server 2022', 'Windows Server 2019', 'Ubuntu 22.04 LTS', 'Debian 12'],
  'Workstation': ['Windows 11 Pro', 'Windows 10 Pro'],
  'Notebook': ['Windows 11 Pro', 'Windows 10 Pro', 'macOS Sonoma'],
  'NAS': ['Synology DSM 7', 'TrueNAS Scale'],
  'Switch': ['Cisco IOS XE', 'Mikrotik RouterOS'],
  'Firewall': ['FortiOS 7.4', 'pfSense 2.7'],
};
const MANUFACTURERS = ['Dell', 'HP', 'Lenovo', 'ASUS', 'Cisco', 'Fortinet', 'Synology'];
const APP_NAMES = ['Excel', 'Chrome', 'Teams', 'Outlook', 'Word', 'SAP', 'AutoCAD', 'Photoshop', 'VS Code', 'Zoom', 'Slack', 'ERP Corporativo', 'Sistema de Faturamento', 'Banco de Dados SQL', 'PowerBI', 'OneDrive', 'WhatsApp Desktop', 'Spotify', 'YouTube', 'Notepad++'];

const TICKET_SUBJECTS = [
  'Servidor lento após atualização', 'Backup noturno falhou', 'Não consigo acessar o sistema', 'Notebook não conecta na VPN',
  'Tela azul ao iniciar', 'Impressora offline', 'E-mail não chega', 'Acesso negado ao compartilhamento',
  'Endpoint com ameaças detectadas', 'Troca de equipamento', 'Configuração de novo usuário', 'Restauração de arquivo excluído',
  'Lentidão na rede', 'Disco quase cheio', 'Certificado SSL expirando', 'Atualização de Windows failing',
];

const TICKET_CATEGORIES = ['Infraestrutura', 'Backup', 'Suporte', 'Segurança', 'Hardware', 'Rede', 'Cloud'];
const TICKET_PRIORITIES = ['Baixa', 'Média', 'Alta', 'Crítica'];
const TICKET_STATUSES = ['open', 'in_progress', 'service_completed', 'resolved', 'closed'];

function generateHostname(type: string, idx: number) {
  if (type === 'Servidor') return `SRV-${String(idx).padStart(2, '0')}`;
  if (type === 'Notebook') return `NOTE-${String(idx).padStart(2, '0')}`;
  if (type === 'NAS') return `NAS-${String(idx).padStart(2, '0')}`;
  return `PC-${String(idx).padStart(3, '0')}`;
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ success: false, error: 'Não autorizado' }, { status: 200 });
    if (user.role !== 'admin') return Response.json({ success: false, error: 'Apenas administradores' }, { status: 200 });

    const body = await req.json();
    const action = body.action;
    const config = body.config || {};

    // === STATUS ===
    if (action === 'status') {
      const counts = {};
      for (const entity of ENTITIES) {
        try {
          const items = await base44.asServiceRole.entities[entity].filter(DEMO_FLAG, '-created_date', 500);
          counts[entity] = items.length;
        } catch { counts[entity] = 0; }
      }
      const hasDemoData = Object.values(counts).some((n) => n > 0);
      return Response.json({ success: true, counts, has_demo_data: hasDemoData });
    }

    // === RESET ===
    if (action === 'reset') {
      for (const entity of ENTITIES) {
        try { await base44.asServiceRole.entities[entity].deleteMany(DEMO_FLAG); }
        catch (err) { console.error(`reset ${entity}:`, err.message); }
      }
      return Response.json({ success: true, deleted: 'all demo records removed' });
    }

    // === SEED (configurable) ===
    if (action === 'seed') {
      const now = new Date();
      const isoNow = now.toISOString();
      const numClients = Math.max(1, Math.min(20, Number(config.clients) || 5));
      const numAssetsPerClient = Math.max(0, Math.min(15, Number(config.assetsPerClient) || 2));
      const numBackupJobs = Math.max(0, Math.min(10, Number(config.backupJobs) || 3));
      const numTickets = Math.max(0, Math.min(20, Number(config.tickets) || 5));
      const numStorageConns = Math.max(0, Math.min(6, Number(config.storageConns) || 3));
      const numAgendaCards = Math.max(0, Math.min(15, Number(config.agendaCards) || 5));
      const created = { total: 0, clients: 0, assets: 0, storage: 0, jobs: 0, history: 0, tickets: 0, agenda: 0, alerts: 0, credentials: 0, patrimonio: 0 };

      // --- CLIENTES (com usuários demo em shared_with) ---
      const clientList = [];
      const clientDemoUsers: { clientId: string; emails: { email: string; name: string }[] }[] = [];
      // Pool de usuários compartilhados entre múltiplas empresas (para demo de compartilhamento)
      const sharedDomain = 'tec.inmsp.com.br';
      const sharedPool = [
        { email: `gestor.ana@${sharedDomain}`, name: 'Ana Paula Lima' },
        { email: `tecnico.bruno@${sharedDomain}`, name: 'Bruno Castro' },
        { email: `gestor.fernanda@${sharedDomain}`, name: 'Fernanda Reis' },
      ];
      for (let i = 0; i < numClients; i++) {
        const name = companyName();
        const city = pick(CITIES);
        const domain = name.split(' ')[0].toLowerCase().replace(/[^a-z]/g, '') + '.com.br';
        // 1-3 usuários demo exclusivos por empresa
        const numUsers = rand(1, 3);
        const emails: { email: string; name: string }[] = [];
        for (let u = 0; u < numUsers; u++) {
          const personNameStr = personName();
          emails.push({ email: emailFromName(personNameStr, domain), name: personNameStr });
        }
        // 1-2 usuários compartilhados (aparecem em múltiplas empresas) — perfis gestor/técnico
        const sharedCount = rand(1, Math.min(2, sharedPool.length));
        const shuffled = [...sharedPool].sort(() => Math.random() - 0.5);
        for (let s = 0; s < sharedCount; s++) {
          emails.push({ email: shuffled[s].email, name: shuffled[s].name });
        }
        clientList.push({
          name, company: name, email: `contato@${domain}`, phone: `(${rand(11, 19)}) ${rand(3000, 3999)}-${rand(1000, 9999)}`,
          status: i % 7 === 6 ? 'inactive' : 'active', contract_type: pick(['contrato', 'avulsa', 'ambos']),
          description: `Empresa fictícia de demonstração localizada em ${city.city}/${city.region}.`,
          shared_with: emails.map((e) => e.email), is_demo: true,
        });
        clientDemoUsers.push({ clientId: '', emails });
      }
      const clientIds = [];
      for (let idx = 0; idx < clientList.length; idx++) {
        const c = clientList[idx];
        try {
          const r = await base44.asServiceRole.entities.Client.create(c);
          clientIds.push({ id: r.id, name: c.name });
          clientDemoUsers[idx].clientId = r.id;
          created.total++; created.clients++;
        } catch (e) { console.error('client:', e.message); }
      }

      // --- STORAGE CONNECTIONS ---
      const storageIds = [];
      const storageProviders = [
        { type: 's3_compatible', label: 'Wasabi', endpoint: 's3.wasabisys.com', region: 'sa-east-1' },
        { type: 's3_compatible', label: 'Backblaze B2', endpoint: 's3.eu-central.backblazeb2.com', region: 'eu-central' },
        { type: 'onedrive', label: 'Microsoft 365', endpoint: '', region: '' },
        { type: 's3_compatible', label: 'AWS S3', endpoint: 's3.amazonaws.com', region: 'sa-east-1' },
      ];
      for (let i = 0; i < numStorageConns && clientIds.length; i++) {
        const client = clientIds[i % clientIds.length];
        const prov = storageProviders[i % storageProviders.length];
        try {
          const r = await base44.asServiceRole.entities.StorageConnection.create({
            client_id: client.id, display_name: `${prov.label} - ${client.name.split(' ')[0]}`, storage_type: prov.type, provider_label: prov.label,
            status: pick(['connected', 'connected', 'connected', 'error']), endpoint: prov.endpoint, region: prov.region, bucket: `demo-bucket-${rand(100, 999)}`,
            storage_used_gb: rand(10, 800), storage_quota_gb: rand(500, 2000), connected_by: user.email, is_demo: true,
          });
          storageIds.push(r.id); created.total++; created.storage++;
        } catch (e) { console.error('storage:', e.message); }
      }

      // --- ASSETS ---
      const assetList = [];
      for (const client of clientIds) {
        for (let i = 0; i < numAssetsPerClient; i++) {
          const type = pick(ASSET_TYPES);
          const hostname = generateHostname(type, assetList.length + 1);
          const status = i === 0 ? 'warning' : pick(['online', 'online', 'online', 'warning', 'offline']);
          const city = pick(CITIES);
          const isCritical = status === 'warning' && Math.random() < 0.6;
          const cpuPct = status === 'offline' ? undefined : (isCritical ? rand(86, 99) : rand(5, 70));
          const memPct = status === 'offline' ? undefined : (isCritical ? rand(86, 98) : rand(10, 75));
          const diskUsed = isCritical ? rand(91, 98) : rand(40, 80);
          const disks = status === 'offline' ? [] : [
            { name: 'C:', label: 'Sistema', type: pick(['SSD', 'NVMe']), total_gb: 512, free_gb: Math.round(512 * (100 - diskUsed) / 100), used_pct: diskUsed },
            { name: 'D:', label: 'Dados', type: 'HD', total_gb: 1000, free_gb: 600, used_pct: 40 },
          ];
          const avStatus = status === 'offline' ? 'unprotected' : pick(['protected', 'protected', 'at_risk']);
          assetList.push({
            hostname, client_id: client.id, asset_type: type, operating_system: pick(OS_OPTIONS[type] || ['Windows 10 Pro']),
            ip_local: `${rand(10, 192)}.${rand(0, 255)}.${rand(0, 255)}.${rand(2, 254)}`, status,
            manufacturer: pick(MANUFACTURERS), model: `${pick(['OptiPlex', 'PowerEdge', 'ThinkCentre', 'ProLiant', 'Latitude'])} ${rand(3000, 9000)}`,
            cpu: `${pick(['Intel i5', 'Intel i7', 'Intel Xeon', 'AMD Ryzen 5', 'AMD Ryzen 7'])} ${rand(1000, 9000)}`, ram: pick(['8 GB', '16 GB', '32 GB', '64 GB', '128 GB']),
            disk: pick(['256GB SSD', '512GB SSD', '1TB SSD', '2x 4TB SAS', '4x 2TB SAS RAID']), disks, location: `${city.city}/${city.region}`,
            agent_version: '4.9.9.2', registered_by_agent: true, last_seen_at: status === 'offline' ? hoursAgo(rand(2, 48)) : minsAgo(rand(1, 30)),
            cpu_usage_pct: cpuPct, memory_usage_pct: memPct, performance_collected_at: minsAgo(rand(1, 15)),
            logged_in_user: status === 'offline' ? undefined : personName(),
            geo_city: city.city, geo_region: city.region, geo_country: city.country,
            geo_lat: city.lat + (Math.random() - 0.5) * 0.4, geo_lng: city.lng + (Math.random() - 0.5) * 0.4,
            av_endpoint_id: `demo-av-${rand(1000, 9999)}`, av_protection_status: avStatus, av_last_scan: hoursAgo(rand(1, 72)),
            av_threats_count: avStatus === 'at_risk' ? rand(1, 5) : 0, av_license_status: 'active', av_last_sync: minsAgo(rand(5, 60)),
            is_demo: true,
          });
        }
      }
      const assetIds = [];
      for (const a of assetList) {
        try { const r = await base44.asServiceRole.entities.Asset.create(a); assetIds.push({ id: r.id, client_id: a.client_id, hostname: a.hostname }); created.total++; created.assets++; }
        catch (e) { console.error('asset:', e.message); }
      }

      // --- BACKUP JOBS ---
      const jobIds = [];
      for (let i = 0; i < numBackupJobs && storageIds.length && clientIds.length; i++) {
        const client = clientIds[i % clientIds.length];
        const storageId = storageIds[i % storageIds.length];
        const matchingAsset = assetIds.find((a) => a.client_id === client.id) || assetIds[0];
        const lastStatus = pick(['success', 'success', 'success', 'failed', 'running']);
        const job = {
          client_id: client.id, hostname: matchingAsset?.hostname || 'SRV-01', asset_id: matchingAsset?.id, storage_connection_id: storageId,
          job_name: `Backup ${matchingAsset?.hostname || 'Server'} ${pick(['Completo', 'Incremental', 'Diário', 'Bare Metal'])}`,
          schedule: pick(['hourly', 'daily', 'daily', 'weekly']), backup_type: pick(['full', 'incremental', 'baremetal']),
          encryption_enabled: true, retention_days: pick([7, 15, 30, 90]), status: lastStatus === 'failed' ? 'error' : 'active',
          last_run_at: hoursAgo(rand(1, 23)), last_run_status: lastStatus, last_run_size_mb: rand(500, 80000),
          total_backup_size_mb: rand(10000, 500000), created_by: user.email, is_demo: true,
        };
        try { const r = await base44.asServiceRole.entities.BackupJob.create(job); jobIds.push({ id: r.id, ...job }); created.total++; created.jobs++; }
        catch (e) { console.error('job:', e.message); }
      }

      // --- BACKUP HISTORY (3 entries per job, recent days) ---
      for (const job of jobIds) {
        for (let d = 0; d < 3; d++) {
          const startedAt = new Date(Date.now() - (d + 1) * 24 * 3600 * 1000 + rand(-2, 2) * 3600 * 1000);
          const completedAt = new Date(startedAt.getTime() + rand(15, 120) * 60 * 1000);
          const status = (job.last_run_status === 'failed' && d === 0) ? 'failed' : d === 2 ? 'partial' : 'success';
          try {
            await base44.asServiceRole.entities.BackupHistory.create({
              backup_job_id: job.id, client_id: job.client_id, hostname: job.hostname, storage_connection_id: job.storage_connection_id,
              run_type: job.backup_type === 'full' ? 'full' : 'incremental', status, started_at: startedAt.toISOString(), completed_at: completedAt.toISOString(),
              duration_ms: completedAt.getTime() - startedAt.getTime(), files_backed_up: rand(500, 30000), size_mb: rand(500, 15000),
              error_message: status === 'failed' ? 'Falha de conexão com storage remoto (timeout)' : '', is_demo: true,
            });
            created.total++; created.history++;
          } catch (e) { console.error('history:', e.message); }
        }
      }

      // --- SUPPORT TICKETS ---
      for (let i = 0; i < numTickets && clientIds.length; i++) {
        const client = clientIds[i % clientIds.length];
        const status = pick(TICKET_STATUSES);
        const ticket = {
          client_id: client.id, ticket_number: `#2026-${String(rand(100000, 999999))}`, category: pick(TICKET_CATEGORIES),
          priority: pick(TICKET_PRIORITIES), subject: pick(TICKET_SUBJECTS),
          description: 'Chamado fictício de demonstração. Este registro não representa um incidente real e foi criado para fins de apresentação.',
          status, source: pick(['user', 'user', 'admin', 'agent_alert']), opened_by_name: personName(),
          opened_by_email: `usuario@${client.name.split(' ')[0].toLowerCase()}.com.br`,
          service_type: pick(['local', 'remoto', 'remoto']), timer_status: status === 'in_progress' ? 'running' : 'idle',
          is_demo: true,
        };
        try { await base44.asServiceRole.entities.SupportTicket.create(ticket); created.total++; created.tickets++; }
        catch (e) { console.error('ticket:', e.message); }
      }

      // --- MONITORING ALERTS (some active, some resolved) ---
      const alertRules = [
        { rule_key: 'high_cpu', rule_name: 'CPU elevada', summary: 'Uso de CPU acima de 85%', priority: 'Alta' },
        { rule_key: 'high_memory', rule_name: 'Memória elevada', summary: 'Uso de memória acima de 90%', priority: 'Alta' },
        { rule_key: 'disk_full', rule_name: 'Disco quase cheio', summary: 'Disco com menos de 10% livre', priority: 'Crítica' },
        { rule_key: 'agent_offline', rule_name: 'Agente offline', summary: 'Sem comunicação do agente há mais de 1h', priority: 'Média' },
        { rule_key: 'backup_failed', rule_name: 'Backup falhou', summary: 'Último backup não concluiu com sucesso', priority: 'Crítica' },
      ];
      const numAlerts = Math.min(alertRules.length, Math.max(2, Math.floor(assetIds.length / 3)));
      for (let i = 0; i < numAlerts && assetIds.length; i++) {
        const asset = assetIds[i % assetIds.length];
        const rule = alertRules[i % alertRules.length];
        const status = pick(['triggered', 'triggered', 'resolved']);
        try {
          await base44.asServiceRole.entities.MonitoringAlert.create({
            fingerprint: `demo-${rule.rule_key}-${asset.id}`, rule_key: rule.rule_key, rule_name: rule.rule_name,
            asset_id: asset.id, client_id: asset.client_id, hostname: asset.hostname, status, priority: rule.priority,
            summary: rule.summary, details: `Alerta fictício de demonstração no ativo ${asset.hostname}.`,
            last_value: rand(80, 99), first_detected_at: hoursAgo(rand(1, 12)), last_detected_at: minsAgo(rand(5, 50)),
            triggered_at: status === 'triggered' ? hoursAgo(rand(1, 8)) : undefined,
            resolved_at: status === 'resolved' ? minsAgo(rand(5, 30)) : undefined, is_demo: true,
          });
          created.total++; created.alerts++;
        } catch (e) { console.error('alert:', e.message); }
      }

      // --- MONITORING: SESSIONS, ACTIVITIES, SCREENSHOTS ---
      const WEBSITE_NAMES = ['google.com', 'youtube.com', 'github.com', 'office365.com', 'whatsapp.com', 'linkedin.com', 'facebook.com', 'instagram.com', 'erp.empresa.com.br', 'intranet.empresa.com.br'];
      const APP_WINDOW_TITLES: Record<string, string> = {
        'Excel': 'Planilha Orçamento 2026.xlsx', 'Chrome': 'Painel Sentix IA', 'Teams': 'Reunião Geral', 'Outlook': 'Caixa de Entrada', 'Word': 'Proposta Comercial.docx', 'SAP': 'SAP Fiori', 'AutoCAD': 'Projeto Planta Baixa', 'Photoshop': 'Edição Banner', 'VS Code': 'main.jsx', 'Zoom': 'Reunião Zoom', 'Slack': '#suporte', 'ERP Corporativo': 'Módulo Financeiro', 'Sistema de Faturamento': 'Notas Fiscais', 'Banco de Dados SQL': 'SQL Server Management', 'PowerBI': 'Dashboard Vendas', 'OneDrive': 'Sincronização', 'WhatsApp Desktop': 'Conversa', 'Spotify': 'Playlist', 'YouTube': 'YouTube', 'Notepad++': 'config.txt',
      };
      for (const a of assetIds) {
        const asset = assetList.find((x) => x.client_id === a.client_id && x.hostname === a.hostname);
        if (!asset || asset.status === 'offline') continue;
        const username = asset.logged_in_user || personName();
        const numSessions = rand(1, 3);
        for (let s = 0; s < numSessions; s++) {
          const loginAt = new Date(Date.now() - rand(10, 600) * 60 * 1000);
          const isActive = s === 0 && Math.random() < 0.5;
          const logoutAt = isActive ? null : new Date(loginAt.getTime() + rand(20, 300) * 60 * 1000);
          try {
            await base44.asServiceRole.entities.AssetSession.create({
              asset_id: a.id, hostname: a.hostname, username,
              login_time: loginAt.toISOString(),
              logout_time: logoutAt ? logoutAt.toISOString() : '',
              duration_ms: logoutAt ? logoutAt.getTime() - loginAt.getTime() : 0,
              is_demo: true,
            });
            created.total++;
          } catch (e) { console.error('session:', e.message); }
        }
        const numActs = rand(5, 12);
        let cursor = Date.now() - rand(0, 120) * 60 * 1000;
        for (let ac = 0; ac < numActs; ac++) {
          const isWebsite = Math.random() < 0.4;
          const appName = isWebsite ? pick(WEBSITE_NAMES) : pick(APP_NAMES);
          const startedAt = new Date(cursor);
          const dur = rand(60, 1800);
          cursor -= dur * 1000;
          const endedAt = new Date(startedAt.getTime() + dur * 1000);
          try {
            await base44.asServiceRole.entities.AssetActivity.create({
              asset_id: a.id, hostname: a.hostname, username,
              app_name: appName,
              window_title: isWebsite ? appName : (APP_WINDOW_TITLES[appName] || appName),
              category: isWebsite ? 'website' : 'application',
              started_at: startedAt.toISOString(),
              ended_at: endedAt.toISOString(),
              duration_seconds: dur,
              is_demo: true,
            });
            created.total++;
          } catch (e) { console.error('activity:', e.message); }
        }
      }
      const screenshotCandidates = assetIds.filter((a) => {
        const asset = assetList.find((x) => x.client_id === a.client_id && x.hostname === a.hostname);
        return asset && asset.status !== 'offline';
      });
      const numScreenshots = Math.min(4, Math.max(1, Math.floor(screenshotCandidates.length / 3)));
      for (let sc = 0; sc < numScreenshots && screenshotCandidates.length; sc++) {
        const a = pick(screenshotCandidates);
        const asset = assetList.find((x) => x.client_id === a.client_id && x.hostname === a.hostname);
        const capturedAt = new Date(Date.now() - rand(5, 300) * 60 * 1000);
        try {
          await base44.asServiceRole.entities.AssetScreenshot.create({
            asset_id: a.id, hostname: a.hostname,
            file_url: `https://placehold.co/1280x720/0f172a/e2e8f0?text=Captura+Demo+${encodeURIComponent(a.hostname)}`,
            requested_by: user.email,
            requested_at: new Date(capturedAt.getTime() - 60 * 1000).toISOString(),
            captured_at: capturedAt.toISOString(),
            username: asset?.logged_in_user || personName(),
            retention_days: 30,
            expires_at: new Date(capturedAt.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString(),
            is_demo: true,
          });
          created.total++;
        } catch (e) { console.error('screenshot:', e.message); }
      }

      // --- AGENDA (board + columns + cards) ---
      if (numAgendaCards > 0) {
        try {
          const board = await base44.asServiceRole.entities.AgendaBoard.create({
            name: 'Agenda Demo', description: 'Quadro fictício de demonstração para apresentações.',
            color: '#ef4b3f', position: 99, visibility: 'admin_shared', owner_email: user.email, is_archived: false, is_demo: true,
          });
          const columnDefs = [
            { name: 'Caixa de entrada', color: '#64748b', position: 0, is_done: false, board_id: board.id },
            { name: 'Planejado', color: '#2563eb', position: 1, is_done: false, board_id: board.id },
            { name: 'Em andamento', color: '#f59e0b', position: 2, is_done: false, board_id: board.id },
            { name: 'Concluído', color: '#16a34a', position: 3, is_done: true, board_id: board.id },
          ];
          const columns = [];
          for (const col of columnDefs) {
            try { const r = await base44.asServiceRole.entities.AgendaColumn.create(col); columns.push(r); }
            catch (e) { console.error('column:', e.message); }
          }
          const agendaSubjects = [
            'Visita técnica preventiva', 'Reunião de alinhamento', 'Instalação de novo ativo', 'Manutenção de servidor',
            'Configuração de backup', 'Renovação de licenças', 'Treinamento de equipe', 'Auditoria de segurança',
            'Atualização de patches', 'Restore de arquivo', 'Reunião comercial', 'Onboarding de cliente',
          ];
          for (let i = 0; i < numAgendaCards && columns.length; i++) {
            const colIdx = i < numAgendaCards / 2 ? 1 : (i < numAgendaCards * 0.8 ? 2 : 0); // most in Planejado/Em andamento
            const card = {
              board_id: board.id, column_id: columns[colIdx].id, title: pick(agendaSubjects),
              description: 'Cartão fictício de demonstração para visualização da agenda.',
              priority: pick(['Baixa', 'Média', 'Alta']), position: i, status: 'active',
              start_at: daysAhead(i < numAgendaCards / 2 ? 1 : 0, rand(8, 18)), end_at: daysAhead(i < numAgendaCards / 2 ? 1 : 0, rand(10, 19)),
              due_at: daysAhead(i < numAgendaCards / 2 ? 1 : 0, rand(9, 18)),
              assigned_to: [user.email], client_id: clientIds[i % clientIds.length]?.id,
              created_by_email: user.email, is_demo: true,
            };
            try { await base44.asServiceRole.entities.AgendaCard.create(card); created.total++; created.agenda++; }
            catch (e) { console.error('card:', e.message); }
          }
        } catch (e) { console.error('agenda board:', e.message); }
      }

      // --- CREDENTIAL VAULT (credenciais fictícias para usuários demo) ---
      const credTemplates = [
        { title: 'E-mail corporativo', category: 'email', url: 'https://mail.google.com' },
        { title: 'Servidor de arquivos', category: 'servidor', url: '' },
        { title: 'Painel do provedor', category: 'nuvem', url: 'https://portal.exemplo.com' },
        { title: 'Banco de dados SQL', category: 'database', url: '' },
        { title: 'Roteador gateway', category: 'rede', url: 'https://192.168.0.1' },
        { title: 'Sistema ERP', category: 'outro', url: 'https://erp.exemplo.com' },
      ];
      for (const cu of clientDemoUsers) {
        if (!cu.clientId) continue;
        const clientName = clientIds.find((c) => c.id === cu.clientId)?.name || 'Demo';
        for (const u of cu.emails) {
          const numCreds = rand(2, 3);
          for (let c = 0; c < numCreds; c++) {
            const tmpl = pick(credTemplates);
            try {
              await base44.asServiceRole.entities.CredentialVault.create({
                client_id: cu.clientId, client_name: clientName, owner_email: u.email,
                title: tmpl.title, category: tmpl.category, username: u.email,
                password: 'enc:demo-credential-not-revealable', url: tmpl.url,
                notes: 'Credencial fictícia de demonstração.', is_admin_created: true,
                created_by_email: user.email, last_rotated_at: isoNow, view_logs: [], is_demo: true,
              });
              created.total++; created.credentials++;
            } catch (e) { console.error('cred:', e.message); }
          }
        }
      }

      // --- PATRIMÔNIO (inventário de equipamentos da empresa, preenchido pelo cliente) ---
      const patrimonyCategories = ['computador', 'notebook', 'monitor', 'impressora', 'servidor', 'rede', 'movel', 'periferico', 'smartphone', 'tablet', 'outro'];
      const patrimonyStatuses = ['em_uso', 'em_uso', 'em_uso', 'estoque', 'manutencao', 'descartado'];
      const patrimonyLocations = ['TI', 'Financeiro', 'Recepção', 'Diretoria', 'Operações', 'Sala de Reunião', 'Home Office'];
      const itemNames: Record<string, string[]> = {
        computador: ['Dell OptiPlex Desktop', 'HP EliteDesk', 'Lenovo ThinkCentre'],
        notebook: ['Dell Latitude 5440', 'Lenovo ThinkPad E14', 'HP ProBook 450'],
        monitor: ['Monitor LG 24"', 'Samsung 27" 4K', 'Dell UltraSharp 32"'],
        impressora: ['Impressora HP LaserJet', 'Multifuncional Epson', 'Impressora Brother'],
        servidor: ['Servidor Dell PowerEdge', 'Servidor HPE ProLiant'],
        rede: ['Switch Cisco 24p', 'Roteador Mikrotik', 'AP Unifi'],
        movel: ['Cadeira Ergonômica', 'Mesa de Trabalho', 'Armário Arquivo'],
        periferico: ['Teclado Logitech', 'Mouse Sem Fio', 'Webcam HD'],
        smartphone: ['iPhone 13', 'Samsung Galaxy A54', 'Motorola Edge'],
        tablet: ['iPad 10ª Gen', 'Samsung Galaxy Tab'],
        outro: ['Estabilizador', 'Nobreak', 'Projetor'],
      };
      for (const client of clientIds) {
        const clientRecord = clientList.find((c) => c.name === client.name);
        const sharedWith = Array.isArray(clientRecord?.shared_with) ? clientRecord!.shared_with : [];
        const numItems = rand(3, 8);
        for (let i = 0; i < numItems; i++) {
          const cat = pick(patrimonyCategories);
          const names = itemNames[cat];
          const purchaseDate = new Date(Date.now() - rand(30, 1800) * 24 * 3600 * 1000).toISOString().slice(0, 10);
          const purchaseValue = rand(300, 25000);
          const usefulLife = pick([3, 4, 5, 5, 8]);
          const warrantyDays = rand(-200, 900);
          const warrantyExp = new Date(Date.now() + warrantyDays * 24 * 3600 * 1000).toISOString().slice(0, 10);
          const linkedAsset = assetIds.find((a) => a.client_id === client.id);
          try {
            await base44.asServiceRole.entities.PatrimonioItem.create({
              client_id: client.id, client_name: client.name,
              patrimony_tag: `PAT-${String(rand(1, 9999)).padStart(5, '0')}`,
              name: pick(names), category: cat,
              manufacturer: pick(['Dell', 'HP', 'Lenovo', 'LG', 'Samsung', 'Apple', 'Cisco', 'Epson']),
              model: `Modelo ${rand(1000, 9999)}`,
              serial_number: `SN${rand(100000, 999999)}`,
              location: pick(patrimonyLocations),
              responsible_person: personName(),
              responsible_email: '',
              purchase_date: purchaseDate,
              purchase_value: purchaseValue,
              useful_life_years: usefulLife,
              warranty_expiration: warrantyExp,
              status: pick(patrimonyStatuses),
              notes: 'Item fictício de demonstração.',
              photo_url: '',
              linked_asset_id: (cat === 'computador' || cat === 'notebook' || cat === 'servidor') && linkedAsset ? linkedAsset.id : '',
              shared_with: sharedWith,
              is_demo: true,
            });
            created.total++; created.patrimonio++;
          } catch (e) { console.error('patrimony:', e.message); }
        }
      }

      return Response.json({ success: true, created });
    }

    // === SIMULATE (live activity generation) ===
    if (action === 'simulate') {
      const result = { updated_assets: 0, new_history: 0, new_alerts: 0, alert_resolved: 0, updated_cards: 0 };
      const now = new Date();

      // Update demo assets with fresh performance metrics + heartbeat
      const demoAssets = await base44.asServiceRole.entities.Asset.filter(DEMO_FLAG, '-created_date', 500).catch(() => []);
      for (const asset of demoAssets) {
        if (asset.status === 'offline' && Math.random() < 0.3) {
          // Occasionally bring an offline asset back online
          try {
            await base44.asServiceRole.entities.Asset.update(asset.id, {
              status: 'online', last_seen_at: now.toISOString(), cpu_usage_pct: rand(5, 60), memory_usage_pct: rand(10, 65),
              performance_collected_at: now.toISOString(), logged_in_user: personName(),
            });
            result.updated_assets++;
          } catch (e) { console.error('sim asset:', e.message); }
        } else if (asset.status !== 'offline') {
          const willWarning = Math.random() < 0.15;
          const newStatus = willWarning ? 'warning' : (Math.random() < 0.05 ? 'offline' : 'online');
          try {
            await base44.asServiceRole.entities.Asset.update(asset.id, {
              status: newStatus,
              last_seen_at: newStatus === 'offline' ? asset.last_seen_at : now.toISOString(),
              cpu_usage_pct: newStatus === 'offline' ? asset.cpu_usage_pct : rand(5, willWarning ? 98 : 75),
              memory_usage_pct: newStatus === 'offline' ? asset.memory_usage_pct : rand(10, willWarning ? 97 : 78),
              performance_collected_at: now.toISOString(),
            });
            result.updated_assets++;
          } catch (e) { console.error('sim asset:', e.message); }
        }
      }

      // Create fresh backup history entries for demo jobs
      const demoJobs = await base44.asServiceRole.entities.BackupJob.filter(DEMO_FLAG, '-created_date', 100).catch(() => []);
      for (const job of demoJobs) {
        if (Math.random() < 0.5) {
          const startedAt = new Date(now.getTime() - rand(5, 55) * 60 * 1000);
          const isRunning = Math.random() < 0.2;
          const completedAt = isRunning ? undefined : new Date(startedAt.getTime() + rand(10, 90) * 60 * 1000);
          const status = isRunning ? 'running' : (Math.random() < 0.15 ? 'failed' : 'success');
          try {
            await base44.asServiceRole.entities.BackupHistory.create({
              backup_job_id: job.id, client_id: job.client_id, hostname: job.hostname, storage_connection_id: job.storage_connection_id,
              run_type: 'incremental', status, started_at: startedAt.toISOString(),
              completed_at: completedAt?.toISOString() || '', duration_ms: completedAt ? completedAt.getTime() - startedAt.getTime() : 0,
              files_backed_up: rand(500, 25000), size_mb: rand(300, 12000),
              error_message: status === 'failed' ? 'Timeout de conexão com storage (demo)' : '', is_demo: true,
            });
            // Update job last_run_at/status
            if (!isRunning) {
              await base44.asServiceRole.entities.BackupJob.update(job.id, {
                last_run_at: startedAt.toISOString(), last_run_status: status === 'failed' ? 'failed' : 'success',
                last_run_size_mb: rand(300, 12000), status: status === 'failed' ? 'error' : 'active',
              });
            }
            result.new_history++;
          } catch (e) { console.error('sim history:', e.message); }
        }
      }

      // Resolve some old alerts, create occasional new ones
      const triggeredAlerts = await base44.asServiceRole.entities.MonitoringAlert.filter({ ...DEMO_FLAG, status: 'triggered' }, '-created_date', 100).catch(() => []);
      for (const alert of triggeredAlerts) {
        if (Math.random() < 0.25) {
          try {
            await base44.asServiceRole.entities.MonitoringAlert.update(alert.id, {
              status: 'resolved', resolved_at: now.toISOString(),
            });
            result.alert_resolved++;
          } catch (e) { console.error('sim resolve:', e.message); }
        }
      }
      // Occasionally create a new alert
      if (demoAssets.length && Math.random() < 0.4) {
        const asset = pick(demoAssets);
        const rule = pick([
          { rule_key: 'high_cpu', rule_name: 'CPU elevada', summary: 'Uso de CPU acima de 85%', priority: 'Alta' },
          { rule_key: 'high_memory', rule_name: 'Memória elevada', summary: 'Uso de memória acima de 90%', priority: 'Alta' },
          { rule_key: 'disk_full', rule_name: 'Disco quase cheio', summary: 'Disco com menos de 10% livre', priority: 'Crítica' },
        ]);
        try {
          await base44.asServiceRole.entities.MonitoringAlert.create({
            fingerprint: `demo-${rule.rule_key}-${asset.id}-${Date.now()}`, rule_key: rule.rule_key, rule_name: rule.rule_name,
            asset_id: asset.id, client_id: asset.client_id, hostname: asset.hostname, status: 'triggered', priority: rule.priority,
            summary: rule.summary, details: `Novo alerta fictício detectado em ${asset.hostname}.`, last_value: rand(85, 99),
            first_detected_at: now.toISOString(), last_detected_at: now.toISOString(), triggered_at: now.toISOString(), is_demo: true,
          });
          result.new_alerts++;
        } catch (e) { console.error('sim alert:', e.message); }
      }

      // Move some agenda cards forward (advance status)
      const demoCards = await base44.asServiceRole.entities.AgendaCard.filter({ ...DEMO_FLAG, status: 'active' }, 'position', 200).catch(() => []);
      const demoColumns = await base44.asServiceRole.entities.AgendaColumn.filter({}, 'position', 500).catch(() => []);
      const doneColumn = demoColumns.find((c) => c.is_done);
      for (const card of demoCards) {
        if (Math.random() < 0.15) {
          try {
            if (doneColumn && Math.random() < 0.5) {
              await base44.asServiceRole.entities.AgendaCard.update(card.id, {
                status: 'completed', completed_at: now.toISOString(), column_id: doneColumn.id,
              });
            } else {
              // Move due date forward by 1 day to simulate activity
              const newDue = new Date(now.getTime() + 24 * 3600 * 1000);
              newDue.setHours(rand(9, 18), 0, 0, 0);
              await base44.asServiceRole.entities.AgendaCard.update(card.id, { due_at: newDue.toISOString() });
            }
            result.updated_cards++;
          } catch (e) { console.error('sim card:', e.message); }
        }
      }

      return Response.json({ success: true, result });
    }

    return Response.json({ success: false, error: 'Ação inválida' }, { status: 200 });
  } catch (error) {
    console.error('manageDemoData error:', error.message);
    return Response.json({ success: false, error: error.message }, { status: 200 });
  }
});
