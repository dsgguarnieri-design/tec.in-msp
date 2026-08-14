import React, { useState, useEffect, useCallback } from "react";
import { base44 } from "@/api/base44Client";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { ShieldCheck, Cloud, HardDrive, History as HistoryIcon, Download, BarChart3, Users, Globe, ScrollText } from "lucide-react";
import { exportToCSV } from "@/utils/exportCSV";
import BackupSummaryCards from "@/components/tecin/backup/BackupSummaryCards";
import StorageConnectionPanel from "@/components/tecin/backup/StorageConnectionPanel";
import BackupJobPanel from "@/components/tecin/backup/BackupJobPanel";
import BackupHistoryPanel from "@/components/tecin/backup/BackupHistoryPanel";
import BackupSlaPanel from "@/components/tecin/backup/BackupSlaPanel";
import PartnerPanel from "@/components/tecin/backup/PartnerPanel";
import SaaSSourcePanel from "@/components/tecin/backup/SaaSSourcePanel";
import AuditLogPanel from "@/components/tecin/backup/AuditLogPanel";
import UnderConstruction from "@/components/tecin/UnderConstruction";
import { useAuth } from "@/lib/AuthContext";
import { useDemoFilter } from "@/contexts/DemoModeContext";

export default function BackupService() {
  const { user } = useAuth();
  const isGestor = user?.role === "gestor";
  const [connections, setConnections] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [history, setHistory] = useState([]);
  const [clients, setClients] = useState([]);
  const [assets, setAssets] = useState([]);
  const [partners, setPartners] = useState([]);
  const [saasSources, setSaasSources] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const demoFilter = useDemoFilter();

  const loadData = useCallback(async () => {
    try {
      const [conns, jbs, hist, clts, asts, prtnrs, saas, audit] = await Promise.all([
        base44.entities.StorageConnection.filter(demoFilter, "-created_date", 500),
        base44.entities.BackupJob.filter(demoFilter, "-created_date", 500),
        base44.entities.BackupHistory.filter(demoFilter, "-started_at", 100),
        base44.entities.Client.filter(demoFilter, "-created_date", 500),
        base44.entities.Asset.filter(demoFilter, "-updated_date", 500),
        base44.entities.Partner.filter(demoFilter, "-created_date", 500),
        base44.entities.SaaSSource.filter(demoFilter, "-created_date", 500),
        base44.entities.AuditLog.filter(demoFilter, "-created_date", 200),
      ]);
      setConnections(conns || []);
      setJobs(jbs || []);
      setHistory(hist || []);
      setClients(clts || []);
      setAssets(asts || []);
      setPartners(prtnrs || []);
      setSaasSources(saas || []);
      setAuditLogs(audit || []);
    } catch (err) {
      // silent
    } finally {
      setLoading(false);
    }
  }, [JSON.stringify(demoFilter)]);

  useEffect(() => {
    loadData();
    const unsub1 = base44.entities.StorageConnection.subscribe(() => loadData());
    const unsub2 = base44.entities.BackupJob.subscribe(() => loadData());
    const unsub3 = base44.entities.BackupHistory.subscribe(() => loadData());
    const unsub4 = base44.entities.SaaSSource.subscribe(() => loadData());
    const unsub5 = base44.entities.AuditLog.subscribe(() => loadData());
    return () => { unsub1(); unsub2(); unsub3(); unsub4(); unsub5(); };
  }, [loadData]);

  if (isGestor) {
    return (
      <UnderConstruction
        title="Em Construção"
        message="O módulo de backup está em desenvolvimento e em breve estará disponível para gestores."
      />
    );
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="w-8 h-8 border-4 border-secondary border-t-primary rounded-full animate-spin"></div>
      </div>
    );
  }

  const handleExportCSV = () => {
    const data = history.map(h => ({
      Job: jobs.find(j => j.id === h.backup_job_id)?.job_name || "",
      Cliente: clients.find(c => c.id === h.client_id)?.name || "",
      Hostname: h.hostname || "",
      Status: h.status || "",
      Tipo: h.run_type || "",
      Inicio: h.started_at ? new Date(h.started_at).toLocaleString("pt-BR") : "",
      Duracao_ms: h.duration_ms || 0,
      Tamanho_MB: h.size_mb || 0,
      Arquivo: h.backup_file_path || "",
      Erro: h.error_message || "",
    }));
    exportToCSV(data, `relatorio-backups-${new Date().toISOString().slice(0, 10)}`);
  };

  return (
    <div data-tour="backup-page">
      <div data-tour="backup-header" className="flex items-center justify-between gap-3 mb-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
            <ShieldCheck className="w-5 h-5 text-primary" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-foreground">Sentix Vault</h1>
            <p className="text-sm text-foreground/50">Backup em Nuvem & Continuidade de Negócios</p>
          </div>
        </div>
        <Button data-tour="backup-export" variant="outline" size="sm" onClick={handleExportCSV} disabled={history.length === 0}>
          <Download className="w-4 h-4 mr-1.5" /> Exportar CSV
        </Button>
      </div>

      <div data-tour="backup-summary"><BackupSummaryCards connections={connections} jobs={jobs} history={history} /></div>

      <Tabs defaultValue="storage" className="w-full">
        <TabsList data-tour="backup-tabs" className="grid w-full grid-cols-7 mb-4 max-w-3xl">
          <TabsTrigger value="storage"><Cloud className="w-4 h-4 mr-1.5" /> Storage</TabsTrigger>
          <TabsTrigger value="jobs"><HardDrive className="w-4 h-4 mr-1.5" /> Jobs</TabsTrigger>
          <TabsTrigger value="saas"><Globe className="w-4 h-4 mr-1.5" /> SaaS</TabsTrigger>
          <TabsTrigger value="audit"><ScrollText className="w-4 h-4 mr-1.5" /> Auditoria</TabsTrigger>
          <TabsTrigger value="history"><HistoryIcon className="w-4 h-4 mr-1.5" /> Histórico</TabsTrigger>
          <TabsTrigger value="sla"><BarChart3 className="w-4 h-4 mr-1.5" /> SLA</TabsTrigger>
          <TabsTrigger value="partners"><Users className="w-4 h-4 mr-1.5" /> Parceiros</TabsTrigger>
        </TabsList>
        <TabsContent data-tour="backup-content" value="storage">
          <StorageConnectionPanel connections={connections} clients={clients} assets={assets} onDataChange={loadData} />
        </TabsContent>
        <TabsContent value="jobs">
          <BackupJobPanel jobs={jobs} clients={clients} connections={connections} assets={assets} onDataChange={loadData} />
        </TabsContent>
        <TabsContent value="saas">
          <SaaSSourcePanel sources={saasSources} clients={clients} connections={connections} onDataChange={loadData} />
        </TabsContent>
        <TabsContent value="audit">
          <AuditLogPanel logs={auditLogs} clients={clients} />
        </TabsContent>
        <TabsContent value="history">
          <BackupHistoryPanel history={history} jobs={jobs} clients={clients} onDataChange={loadData} />
        </TabsContent>
        <TabsContent value="sla">
          <BackupSlaPanel />
        </TabsContent>
        <TabsContent value="partners">
          <PartnerPanel partners={partners} onDataChange={loadData} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
