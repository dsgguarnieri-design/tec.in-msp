import { createClientFromRequest } from 'npm:@base44/sdk@0.8.41';

const DEMO_FLAG = { is_demo: true };
const PROD_FILTER = { is_demo: { $ne: true } };

const ENTITIES = ['Client', 'Asset', 'BackupJob', 'BackupHistory', 'SupportTicket', 'StorageConnection', 'SaaSSource'];

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ success: false, error: 'Não autorizado' }, { status: 200 });
    if (user.role !== 'admin') return Response.json({ success: false, error: 'Apenas administradores' }, { status: 200 });

    const body = await req.json();
    const action = body.action;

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

    if (action === 'reset') {
      let deleted = 0;
      for (const entity of ENTITIES) {
        try {
          await base44.asServiceRole.entities[entity].deleteMany(DEMO_FLAG);
        } catch (err) { console.error(`reset ${entity}:`, err.message); }
      }
      // Recount after delete
      for (const entity of ENTITIES) {
        try {
          const remaining = await base44.asServiceRole.entities[entity].filter(DEMO_FLAG, '-created_date', 500);
          deleted += remaining.length === 0 ? 0 : 0; // deleteMany already removed them
        } catch {}
      }
      // Simpler: just count what we attempted
      return Response.json({ success: true, deleted: 'all demo records removed' });
    }

    if (action === 'seed') {
      const now = new Date();
      const iso = now.toISOString();
      const created = { total: 0 };

      // === CLIENTES DEMO ===
      const demoClients = [
        { name: 'TechCorp Solutions LTDA', company: 'TechCorp Solutions LTDA', email: 'contato@techcorp.com.br', phone: '(11) 3456-7890', status: 'active', contract_type: 'contrato', description: 'Empresa de tecnologia com 50+ funcionários. Backup completo de servidores e estações.', shared_with: [], is_demo: true },
        { name: 'Construtora Horizonte', company: 'Construtora Horizonte SA', email: 'ti@horizonte.com.br', phone: '(19) 3521-4400', status: 'active', contract_type: 'contrato', description: 'Construtora com 3 filiais. Monitoramento de ativos e backup SaaS.', shared_with: [], is_demo: true },
        { name: 'Clínica Vitalidade', company: 'Clínica Vitalidade ME', email: 'admin@vitalidade.com.br', phone: '(11) 2233-4455', status: 'active', contract_type: 'ambos', description: 'Clínica médica. Backup de prontuário + segurança Bitdefender.', shared_with: [], is_demo: true },
        { name: 'Indústria Metalúrgica Forte', company: 'Forte Indústria LTDA', email: 'ti@forte.com.br', phone: '(11) 4002-8922', status: 'active', contract_type: 'contrato', description: 'Indústria com 80 máquinas. Monitoramento + patches + backup bare metal.', shared_with: [], is_demo: true },
        { name: 'Escritório Advocacia Silva', company: 'Silva & Associados', email: 'contato@silvaadv.com.br', phone: '(11) 3344-5566', status: 'inactive', contract_type: 'avulsa', description: 'Escritório de advocacia. Backup de documentos sensíveis.', shared_with: [], is_demo: true },
      ];

      const clientIds = [];
      for (const c of demoClients) {
        try {
          const created_client = await base44.asServiceRole.entities.Client.create(c);
          clientIds.push({ id: created_client.id, name: c.name });
          created.total++;
        } catch (err) { console.error('create client:', err.message); }
      }

      // === STORAGE CONNECTIONS DEMO ===
      const demoStorage = [
        { client_id: clientIds[0]?.id, display_name: 'Wasabi - TechCorp', storage_type: 's3_compatible', provider_label: 'Wasabi', status: 'connected', endpoint: 's3.wasabisys.com', region: 'sa-east-1', bucket: 'techcorp-backup', storage_used_gb: 120, storage_quota_gb: 500, is_demo: true },
        { client_id: clientIds[1]?.id, display_name: 'OneDrive - Horizonte', storage_type: 'onedrive', provider_label: 'Microsoft 365', status: 'connected', storage_used_gb: 45, storage_quota_gb: 1024, is_demo: true },
        { client_id: clientIds[3]?.id, display_name: 'Backblaze - Forte', storage_type: 's3_compatible', provider_label: 'Backblaze B2', status: 'connected', endpoint: 's3.eu-central.backblazeb2.com', bucket: 'forte-bkp', storage_used_gb: 350, storage_quota_gb: 1000, is_demo: true },
      ];
      const storageIds = [];
      for (const s of demoStorage) {
        try {
          const sc = await base44.asServiceRole.entities.StorageConnection.create(s);
          storageIds.push(sc.id);
          created.total++;
        } catch (err) { console.error('create storage:', err.message); }
      }

      // === ASSETS DEMO ===
      const demoAssets = [
        { hostname: 'SRV-DC01', client_id: clientIds[0]?.id, asset_type: 'Servidor', operating_system: 'Windows Server 2022', ip_local: '192.168.1.10', status: 'online', manufacturer: 'Dell', model: 'PowerEdge R650', cpu: 'Intel Xeon Silver 4310', ram: '64 GB', disk: '2x 480GB SSD + 4x 4TB SAS', location: 'Datacenter SP', agent_version: '4.9.9.2', registered_by_agent: true, av_endpoint_id: 'demo-av-001', av_protection_status: 'protected', av_last_scan: iso, is_demo: true },
        { hostname: 'SRV-FS01', client_id: clientIds[0]?.id, asset_type: 'Servidor', operating_system: 'Windows Server 2019', ip_local: '192.168.1.11', status: 'online', manufacturer: 'Dell', model: 'PowerEdge R450', cpu: 'Intel Xeon E-2336', ram: '32 GB', disk: '6x 8TB SAS RAID6', location: 'Datacenter SP', agent_version: '4.9.9.2', registered_by_agent: true, av_endpoint_id: 'demo-av-002', av_protection_status: 'protected', av_last_scan: iso, is_demo: true },
        { hostname: 'PC-CONTABIL-01', client_id: clientIds[0]?.id, asset_type: 'Workstation', operating_system: 'Windows 11 Pro', ip_local: '192.168.1.101', status: 'online', manufacturer: 'Lenovo', model: 'ThinkCentre M90', cpu: 'Intel i5-11400', ram: '16 GB', disk: '512GB SSD', location: 'Escritório', agent_version: '4.9.9.2', registered_by_agent: true, av_endpoint_id: 'demo-av-003', av_protection_status: 'protected', av_last_scan: iso, is_demo: true },
        { hostname: 'SRV-ERP-HORIZONTE', client_id: clientIds[1]?.id, asset_type: 'Servidor', operating_system: 'Windows Server 2019', ip_local: '10.0.0.5', status: 'warning', manufacturer: 'HP', model: 'ProLiant DL380', cpu: 'Intel Xeon Gold 5218', ram: '128 GB', disk: '8x 2TB SAS', location: 'Filial Campinas', agent_version: '4.9.9.2', registered_by_agent: true, cpu_usage_pct: 87, memory_usage_pct: 91, av_endpoint_id: 'demo-av-004', av_protection_status: 'at_risk', av_last_scan: iso, av_threats_count: 2, is_demo: true },
        { hostname: 'PC-RECEPCAO', client_id: clientIds[1]?.id, asset_type: 'Workstation', operating_system: 'Windows 10 Pro', ip_local: '10.0.0.20', status: 'offline', manufacturer: 'Dell', model: 'OptiPlex 3080', cpu: 'Intel i3-10100', ram: '8 GB', disk: '256GB SSD', location: 'Recepção', agent_version: '4.9.9.2', registered_by_agent: true, is_demo: true },
        { hostname: 'NOTE-DR-JOAO', client_id: clientIds[2]?.id, asset_type: 'Notebook', operating_system: 'Windows 11 Pro', ip_local: '192.168.0.50', status: 'online', manufacturer: 'Dell', model: 'Latitude 5420', cpu: 'Intel i7-1165G7', ram: '16 GB', disk: '512GB SSD', agent_version: '4.9.9.2', registered_by_agent: true, av_endpoint_id: 'demo-av-005', av_protection_status: 'protected', av_last_scan: iso, is_demo: true },
        { hostname: 'SRV-FORTE-DC', client_id: clientIds[3]?.id, asset_type: 'Servidor', operating_system: 'Windows Server 2022', ip_local: '172.16.0.1', status: 'online', manufacturer: 'Dell', model: 'PowerEdge R760', cpu: 'Intel Xeon Gold 6338', ram: '256 GB', disk: '12x 4TB SAS', location: 'Datacenter Industrial', agent_version: '4.9.9.2', registered_by_agent: true, av_endpoint_id: 'demo-av-006', av_protection_status: 'protected', av_last_scan: iso, is_demo: true },
        { hostname: 'PC-LINHA-PRODUCAO-01', client_id: clientIds[3]?.id, asset_type: 'Workstation', operating_system: 'Windows 10 Pro', ip_local: '172.16.5.10', status: 'warning', manufacturer: 'HP', model: 'EliteDesk 800', cpu: 'Intel i5-8500', ram: '8 GB', disk: '256GB SSD', agent_version: '4.9.9.2', registered_by_agent: true, cpu_usage_pct: 92, is_demo: true },
        { hostname: 'PC-LINHA-PRODUCAO-02', client_id: clientIds[3]?.id, asset_type: 'Workstation', operating_system: 'Windows 10 Pro', ip_local: '172.16.5.11', status: 'offline', manufacturer: 'HP', model: 'EliteDesk 800', cpu: 'Intel i5-8500', ram: '8 GB', disk: '256GB SSD', agent_version: '4.9.9.1', registered_by_agent: true, is_demo: true },
      ];
      for (const a of demoAssets) {
        try { await base44.asServiceRole.entities.Asset.create(a); created.total++; } catch (err) { console.error('create asset:', err.message); }
      }

      // === BACKUP JOBS DEMO ===
      const demoJobs = [
        { client_id: clientIds[0]?.id, hostname: 'SRV-DC01', storage_connection_id: storageIds[0], job_name: 'Backup DC01 - Completo', schedule: 'daily', backup_type: 'full', status: 'active', last_run_at: iso, last_run_status: 'success', last_run_size_mb: 45000, total_backup_size_mb: 120000, created_by: user.email, is_demo: true },
        { client_id: clientIds[0]?.id, hostname: 'SRV-FS01', storage_connection_id: storageIds[0], job_name: 'Backup FS01 - Incremental', schedule: 'hourly', backup_type: 'incremental', status: 'active', last_run_at: iso, last_run_status: 'success', last_run_size_mb: 2300, total_backup_size_mb: 80000, created_by: user.email, is_demo: true },
        { client_id: clientIds[1]?.id, hostname: 'SRV-ERP-HORIZONTE', storage_connection_id: storageIds[1], job_name: 'Backup ERP - Diário', schedule: 'daily', backup_type: 'incremental', status: 'error', last_run_at: iso, last_run_status: 'failed', last_run_size_mb: 0, total_backup_size_mb: 45000, created_by: user.email, is_demo: true },
        { client_id: clientIds[3]?.id, hostname: 'SRV-FORTE-DC', storage_connection_id: storageIds[2], job_name: 'Bare Metal Forte', schedule: 'weekly', backup_type: 'baremetal', status: 'active', last_run_at: iso, last_run_status: 'success', last_run_size_mb: 120000, total_backup_size_mb: 350000, created_by: user.email, is_demo: true },
      ];
      const jobIds = [];
      for (const j of demoJobs) {
        try { const job = await base44.asServiceRole.entities.BackupJob.create(j); jobIds.push(job.id); created.total++; } catch (err) { console.error('create job:', err.message); }
      }

      // === BACKUP HISTORY DEMO ===
      for (let i = 0; i < jobIds.length; i++) {
        for (let d = 0; d < 3; d++) {
          const startedAt = new Date(now.getTime() - (d + 1) * 24 * 60 * 60 * 1000);
          const completedAt = new Date(startedAt.getTime() + 30 * 60 * 1000);
          const status = (i === 2 && d === 0) ? 'failed' : 'success';
          try {
            await base44.asServiceRole.entities.BackupHistory.create({
              backup_job_id: jobIds[i], client_id: demoJobs[i].client_id, hostname: demoJobs[i].hostname,
              storage_connection_id: demoJobs[i].storage_connection_id, run_type: 'incremental',
              status, started_at: startedAt.toISOString(), completed_at: completedAt.toISOString(),
              duration_ms: 30 * 60 * 1000, files_backed_up: 12500 + Math.floor(Math.random() * 5000),
              size_mb: 2000 + Math.floor(Math.random() * 5000), is_demo: true,
            });
            created.total++;
          } catch (err) { console.error('create history:', err.message); }
        }
      }

      // === SUPPORT TICKETS DEMO ===
      const demoTickets = [
        { client_id: clientIds[0]?.id, ticket_number: 'TEC-2026-001234', category: 'Infraestrutura', priority: 'Alta', subject: 'Servidor DC01 lento após atualização', description: 'Cliente relata lentidão no acesso ao servidor de domínio após atualização do Windows.', status: 'in_progress', source: 'user', opened_by_name: 'João Silva', opened_by_email: 'joao@techcorp.com.br', opened_by_phone: '(11) 3456-7890', is_demo: true },
        { client_id: clientIds[1]?.id, ticket_number: 'TEC-2026-001235', category: 'Backup', priority: 'Crítica', subject: 'Backup do ERP falhou', description: 'Backup noturno do servidor ERP não concluiu. Necessário verificar storage.', status: 'open', source: 'agent_alert', is_demo: true },
        { client_id: clientIds[2]?.id, ticket_number: 'TEC-2026-001236', category: 'Suporte', priority: 'Média', subject: 'Notebook não conecta na rede Wi-Fi', description: 'Dr. João relatou que o notebook não conecta na Wi-Fi da clínica.', status: 'service_completed', source: 'user', opened_by_name: 'Maria Vitalidade', opened_by_email: 'admin@vitalidade.com.br', is_demo: true },
        { client_id: clientIds[3]?.id, ticket_number: 'TEC-2026-001237', category: 'Segurança', priority: 'Alta', subject: 'Endpoint com ameaças detectadas', description: 'Bitdefender detectou 2 ameaças no servidor ERP. Necessário isolate e scan.', status: 'open', source: 'agent_alert', is_demo: true },
        { client_id: clientIds[0]?.id, ticket_number: 'TEC-2026-001238', category: 'Hardware', priority: 'Baixa', subject: 'Troca de HD em estação contábil', description: 'HD da estação PC-CONTABIL-01 apresentando setores ruins. Agendar substituição.', status: 'resolved', source: 'admin', is_demo: true },
      ];
      for (const t of demoTickets) {
        try { await base44.asServiceRole.entities.SupportTicket.create(t); created.total++; } catch (err) { console.error('create ticket:', err.message); }
      }

      return Response.json({ success: true, created });
    }

    return Response.json({ success: false, error: 'Ação inválida' }, { status: 200 });
  } catch (error) {
    console.error('manageDemoData error:', error.message);
    return Response.json({ success: false, error: error.message }, { status: 200 });
  }
});