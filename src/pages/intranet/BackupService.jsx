import React, { useState, useEffect, useCallback, useRef } from "react";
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
import {readBackupView,saveBackupView,lastBackupSection} from "@/components/tecin/backup/backupViewCache";

import {mergeStorageUsage} from "@/components/tecin/backup/storageUsageState";

export default function BackupService() {
  const { user } = useAuth();
  const isGestor = user?.role === "gestor";
  const [connections, setConnections] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [history, setHistory] = useState([]);
  const [activeTasks, setActiveTasks] = useState([]);
  const [clients, setClients] = useState([]);
  const [assets, setAssets] = useState([]);
  const [partners, setPartners] = useState([]);
  const [saasSources, setSaasSources] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [activeTab, setActiveTab] = useState(()=>lastBackupSection(user?.id));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const refreshTimerRef = useRef(null);
  const loadPromiseRef = useRef(null);
  const lastLoadAtRef = useRef(0);
  const rateLimitRetryRef = useRef(0);
  const hasLoadedDataRef = useRef(false);
  const loadDataRef = useRef(null);
  const mountedRef = useRef(false);
  const pendingLoadRef = useRef(false);
  const [syncing, setSyncing] = useState(false);
  const activeTabRef = useRef(activeTab);
  activeTabRef.current = activeTab;
  const emptySaasRef = useRef(false);
  const saasSourcesRef = useRef(saasSources);
  saasSourcesRef.current = saasSources;
  const demoFilter = useDemoFilter();
  const includeDemo = demoFilter.is_demo === true;

  const usageUpdatesRef = useRef(new Map());
  const usageScopeRef = useRef('');
  const usageScope = String(user?.id || '') + ':' + includeDemo;
  if (usageScopeRef.current !== usageScope) { usageScopeRef.current = usageScope; usageUpdatesRef.current.clear(); }
  const onStorageUsage = useCallback((rows) => {
    for (const row of rows) {
      const previous = usageUpdatesRef.current.get(row.id);
      if (!previous || Date.parse(row.storage_usage_updated_at) >= Date.parse(previous.storage_usage_updated_at)) usageUpdatesRef.current.set(row.id, row);
    }
    setConnections(previous => mergeStorageUsage(previous, rows));
  }, []);

  const restoredViewRef = useRef('');
  const applyCachedView = (data) => {
    setConnections(mergeStorageUsage(data.connections || [], [...usageUpdatesRef.current.values()])); setJobs(data.jobs || []); setHistory(data.history || []);
    setActiveTasks(data.active_tasks || []); setClients(data.clients || []); setAssets(data.assets || []);
    if(activeTab === 'saas') setSaasSources(data.sources || []);
    if(activeTab === 'partners') setPartners(data.partners || []);
    if(activeTab === 'audit') setAuditLogs(data.audit || []);
    hasLoadedDataRef.current=true;setLoading(false);
  };
  const loadData = useCallback(async () => {
    if (!mountedRef.current) return;
    const cacheScope=String(user?.id || '')+':'+user?.role+':'+includeDemo+':'+activeTab;
    if(restoredViewRef.current!==cacheScope){
      restoredViewRef.current=cacheScope;
      const cached=readBackupView(user?.id,user?.role,includeDemo,activeTab);
      if(cached) applyCachedView(cached);
    }
    if (loadPromiseRef.current) { pendingLoadRef.current = true; return; }
    loadPromiseRef.current = true;
    try {
      const response = await base44.functions.invoke("listBackupData", { include_demo: includeDemo, section: activeTab });
      if (!mountedRef.current) return;
      if (activeTabRef.current !== activeTab) { pendingLoadRef.current = true; return; }
      if (!response.data?.success) throw new Error(response.data?.error || "Falha ao carregar backups");
      const {connections:conns,jobs:jbs,history:hist,clients:clts,assets:asts,partners:prtnrs,sources:saas,audit,active_tasks:active} = response.data;
      setError("");
      setSyncing(false);
      const measuredConnections = mergeStorageUsage(conns || [], [...usageUpdatesRef.current.values()]);
      setConnections(measuredConnections);
      setJobs(jbs || []);
      setHistory(hist || []);
      setActiveTasks(active || []);
      setClients(clts || []);
      setAssets(asts || []);
      if (activeTab === "partners") setPartners(prtnrs || []);
      if (activeTab === "saas" && Array.isArray(saas)) {
        if (saas.length || emptySaasRef.current || !saasSourcesRef.current.length) {
          setSaasSources(saas);
          emptySaasRef.current = false;
        } else {
          // Confirm an unexpected empty response before erasing visible sources.
          emptySaasRef.current = true;
          pendingLoadRef.current = true;
        }
      }
      if (activeTab === "audit") setAuditLogs(audit || []);
      saveBackupView(user?.id,user?.role,includeDemo,activeTab,{...response.data, connections: measuredConnections});
      hasLoadedDataRef.current = true;
      rateLimitRetryRef.current = 0;
      lastLoadAtRef.current = Date.now();
    } catch (err) {
      if (!mountedRef.current) return;
      const message = err.response?.data?.error || err.message || "Não foi possível carregar os backups";
      const rateLimited = err.response?.status === 429 || /rate limit|too many requests|429/i.test(message);
      if (rateLimited && !refreshTimerRef.current) {
        const retryAfter = Number(err.response?.headers?.['retry-after'] || 0) * 1000;
        const delay = Math.max(retryAfter, Math.min(60000, 15000 * (2 ** Math.min(rateLimitRetryRef.current, 4))));
        rateLimitRetryRef.current += 1;
        refreshTimerRef.current = setTimeout(() => {
          refreshTimerRef.current = null;
          loadDataRef.current?.();
        }, delay);
      }
      if (rateLimited) { setSyncing(true); setError(""); if (!hasLoadedDataRef.current) setLoading(true); }
      if (!hasLoadedDataRef.current && !rateLimited) {
        setError(message);
      }
    } finally {
      loadPromiseRef.current = null;
      if (!mountedRef.current) return;
      if (!refreshTimerRef.current || hasLoadedDataRef.current) setLoading(false);
      if (pendingLoadRef.current && !refreshTimerRef.current) {
        pendingLoadRef.current = false;
        refreshTimerRef.current = setTimeout(() => { refreshTimerRef.current = null; loadDataRef.current?.(); }, 15000);
      }
    }
  }, [includeDemo, activeTab, user?.id, user?.role]);

  loadDataRef.current = loadData;

  const scheduleDataRefresh = useCallback(() => {
    if (!mountedRef.current) return;
    if (refreshTimerRef.current) return;
    const elapsed = Date.now() - lastLoadAtRef.current;
    const delay = Math.max(15000, 15000 - elapsed);
    refreshTimerRef.current = setTimeout(() => {
      refreshTimerRef.current = null;
      loadDataRef.current?.();
    }, delay);
  }, [loadData]);

  useEffect(() => {
    mountedRef.current = true;
    loadDataRef.current?.();
    const unsub1 = base44.entities.StorageConnection.subscribe(scheduleDataRefresh);
    const unsub2 = base44.entities.BackupJob.subscribe(scheduleDataRefresh);
    const unsub3 = base44.entities.BackupHistory.subscribe(scheduleDataRefresh);
    const unsub4 = activeTab === "saas" ? base44.entities.SaaSSource.subscribe(scheduleDataRefresh) : () => {};
    const unsub5 = activeTab === "audit" ? base44.entities.AuditLog.subscribe(scheduleDataRefresh) : () => {};
    return () => {
      mountedRef.current = false;
      unsub1(); unsub2(); unsub3(); unsub4(); unsub5();
      if (refreshTimerRef.current) { clearTimeout(refreshTimerRef.current); refreshTimerRef.current = null; }
    };
  }, [loadData, scheduleDataRefresh]);

  useEffect(() => {
    if (!user?.id || includeDemo) return;
    let disposed = false, busy = false;
    const refresh = async () => {
      if (disposed || busy || document.visibilityState === 'hidden') return;
      busy = true;
      try {
        if (user.role === 'admin') {
          const response = await base44.functions.invoke('refreshStorageUsage', {});
          if (!disposed && response.data?.success) onStorageUsage(response.data.measurements || []);
        }
        if (!disposed) scheduleDataRefresh();
      } catch (_error) { /* Keep the last measurement; retry on the next cycle. */ }
      finally { busy = false; }
    };
    const initial = setTimeout(refresh, 10000);
    const interval = setInterval(refresh, 5 * 60 * 1000);
    return () => { disposed = true; clearTimeout(initial); clearInterval(interval); };
  }, [user?.id, user?.role, includeDemo, onStorageUsage, scheduleDataRefresh]);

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
      <div className="flex flex-col items-center justify-center gap-4 py-20">
        <div className="w-8 h-8 border-4 border-secondary border-t-primary rounded-full animate-spin"></div>
        <p className="text-sm text-foreground/60">{syncing ? "Aguardando liberação de requisições. O painel tentará carregar automaticamente." : "Carregando backups..."}</p>
      </div>
    );
  }

  if (error) return <div role="alert" className="p-6 border rounded-lg space-y-3"><p>{error}</p><Button onClick={loadData}>Tentar novamente</Button></div>;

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
      {syncing && <p role="status" className="mb-3 rounded-md border border-border p-3 text-sm text-foreground/60">Atualização temporariamente limitada. Os dados carregados continuam disponíveis; nova tentativa automática em andamento.</p>}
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

      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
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
          <StorageConnectionPanel connections={connections} clients={clients} assets={assets} onDataChange={scheduleDataRefresh} onStorageUsage={onStorageUsage} />
        </TabsContent>
        <TabsContent value="jobs">
          <BackupJobPanel jobs={jobs} clients={clients} connections={connections} assets={assets} history={history} activeTasks={activeTasks} onDataChange={scheduleDataRefresh} />
        </TabsContent>
        <TabsContent value="saas">
          <SaaSSourcePanel sources={saasSources} clients={clients} connections={connections} onDataChange={scheduleDataRefresh} />
        </TabsContent>
        <TabsContent value="audit">
          <AuditLogPanel logs={auditLogs} clients={clients} />
        </TabsContent>
        <TabsContent value="history">
          <BackupHistoryPanel history={history} jobs={jobs} clients={clients} onDataChange={scheduleDataRefresh} />
        </TabsContent>
        <TabsContent value="sla">
          <BackupSlaPanel />
        </TabsContent>
        <TabsContent value="partners">
          <PartnerPanel partners={partners} onDataChange={scheduleDataRefresh} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

