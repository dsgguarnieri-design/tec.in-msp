import React, { useCallback, useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { toast } from "@/components/ui/use-toast";
import { Terminal, Power, Lock, Play, AlertTriangle, Loader2 } from "lucide-react";

export default function RemoteCommandPanel({ asset, canAgent }) {
  const [cmdInput, setCmdInput] = useState("");
  const [executingCmd, setExecutingCmd] = useState(false);
  const [executingPower, setExecutingPower] = useState(null);
  const [latestCmdTask, setLatestCmdTask] = useState(null);

  const loadLatestCommand = useCallback(async () => {
    try {
      const tasks = await base44.entities.AssetTask.filter(
        { asset_id: asset.id, task_type: "execute_cmd" },
        "-created_date",
        1
      );
      setLatestCmdTask(tasks?.[0] || null);
    } catch (err) {
      console.error("Falha ao consultar resultado do comando:", err);
    }
  }, [asset.id]);

  useEffect(() => {
    if (!canAgent || !asset.registered_by_agent) return undefined;
    loadLatestCommand();
    const unsubscribe = base44.entities.AssetTask.subscribe((event) => {
      if (event?.data?.asset_id === asset.id && event?.data?.task_type === "execute_cmd") {
        loadLatestCommand();
      }
    });
    const interval = latestCmdTask?.status === "pending" ? setInterval(loadLatestCommand, 3000) : null;
    return () => {
      unsubscribe?.();
      if (interval) clearInterval(interval);
    };
  }, [asset.id, asset.registered_by_agent, canAgent, latestCmdTask?.status, loadLatestCommand]);

  if (!canAgent || !asset.registered_by_agent) {
    return null;
  }

  const handleExecuteCmd = async () => {
    if (!cmdInput.trim()) {
      toast({ title: "Erro", description: "Digite um comando válido.", variant: "destructive" });
      return;
    }

    if (!window.confirm(`Executar comando no CMD da máquina "${asset.hostname}"?\n\nComando: ${cmdInput}`)) {
      return;
    }

    setExecutingCmd(true);
    try {
      const response = await base44.functions.invoke("executeCmd", {
        asset_id: asset.id,
        command: cmdInput,
      });

      if (response.data?.success) {
        toast({ title: "Sucesso", description: "Comando enviado para execução. O resultado será exibido em breve." });
        setCmdInput("");
        await loadLatestCommand();
      } else {
        toast({ title: "Erro", description: response.data?.error || "Falha ao enviar comando.", variant: "destructive" });
      }
    } catch (err) {
      toast({ title: "Erro", description: err.message || "Tente novamente.", variant: "destructive" });
    } finally {
      setExecutingCmd(false);
    }
  };

  const handlePowerCommand = async (action) => {
    const actionLabel = {
      shutdown: "Desligar",
      restart: "Reiniciar",
      lock: "Bloquear",
    }[action];

    if (!window.confirm(`${actionLabel} a máquina "${asset.hostname}"?\n\nEsta ação não pode ser desfeita.`)) {
      return;
    }

    setExecutingPower(action);
    try {
      const response = await base44.functions.invoke("powerCommand", {
        asset_id: asset.id,
        power_action: action,
      });

      if (response.data?.success) {
        toast({ title: "Sucesso", description: `Comando de ${actionLabel.toLowerCase()} enviado para a máquina.` });
      } else {
        toast({ title: "Erro", description: response.data?.error || "Falha ao enviar comando.", variant: "destructive" });
      }
    } catch (err) {
      toast({ title: "Erro", description: err.message || "Tente novamente.", variant: "destructive" });
    } finally {
      setExecutingPower(null);
    }
  };

  return (
    <div>
      <h4 className="text-xs font-heading font-bold text-foreground/60 uppercase tracking-wider mb-3">Controle Remoto</h4>
      <div className="space-y-3">
        {/* CMD Execution */}
        <div className="rounded-lg border border-border p-4 bg-card">
          <div className="flex items-center gap-2 mb-3">
            <Terminal className="w-4 h-4 text-foreground/60" />
            <h5 className="text-sm font-semibold text-foreground">Executar Comando (CMD)</h5>
          </div>
          <div className="space-y-2">
            <input
              type="text"
              value={cmdInput}
              onChange={(e) => setCmdInput(e.target.value)}
              placeholder="Ex: ipconfig, tasklist, systeminfo..."
              className="w-full px-3 py-2 rounded-md border border-border bg-background text-sm text-foreground placeholder-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary"
              disabled={executingCmd}
              onKeyPress={(e) => e.key === "Enter" && handleExecuteCmd()}
            />
            <div className="flex justify-end">
              <button
                onClick={handleExecuteCmd}
                disabled={executingCmd || !cmdInput.trim()}
                className="w-full sm:w-44 px-3 py-2 rounded-md bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2"
              >
                {executingCmd ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Executando...
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4" />
                    Executar
                  </>
                )}
              </button>
            </div>
          </div>
          <p className="text-xs text-foreground/50 mt-2">
            ⚠️ Comandos são executados com privilégios do agente. Use com cuidado.
          </p>
        </div>

        {latestCmdTask && (
          <div className="rounded-lg border border-border p-4 bg-card">
            <div className="flex items-center justify-between gap-2 mb-2">
              <h5 className="text-sm font-semibold text-foreground">Resultado mais recente</h5>
              <span className={`text-[10px] font-medium ${
                latestCmdTask.status === "completed"
                  ? "text-green-600"
                  : latestCmdTask.status === "failed"
                    ? "text-destructive"
                    : "text-amber-600"
              }`}>
                {latestCmdTask.status === "completed" ? "Concluido" : latestCmdTask.status === "failed" ? "Falhou" : "Aguardando agente"}
              </span>
            </div>
            {(latestCmdTask.result?.output || latestCmdTask.result?.message) && (
              <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-words text-xs text-foreground/70 font-mono-tech">
                {latestCmdTask.result?.output || latestCmdTask.result?.message}
              </pre>
            )}
          </div>
        )}

        {/* Power Commands */}
        <div className="rounded-lg border border-border p-4 bg-card">
          <div className="flex items-center gap-2 mb-3">
            <Power className="w-4 h-4 text-foreground/60" />
            <h5 className="text-sm font-semibold text-foreground">Comandos de Energia</h5>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:max-w-xl">
            <button
              onClick={() => handlePowerCommand("restart")}
              disabled={executingPower === "restart"}
              className="px-3 py-2 rounded-md bg-blue-100 text-blue-700 text-sm font-medium hover:bg-blue-200 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-1"
            >
              {executingPower === "restart" ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Power className="w-3.5 h-3.5" />
              )}
              Reiniciar
            </button>
            <button
              onClick={() => handlePowerCommand("shutdown")}
              disabled={executingPower === "shutdown"}
              className="px-3 py-2 rounded-md bg-red-100 text-red-700 text-sm font-medium hover:bg-red-200 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-1"
            >
              {executingPower === "shutdown" ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Power className="w-3.5 h-3.5" />
              )}
              Desligar
            </button>
            <button
              onClick={() => handlePowerCommand("lock")}
              disabled={executingPower === "lock"}
              className="px-3 py-2 rounded-md bg-amber-100 text-amber-700 text-sm font-medium hover:bg-amber-200 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-1"
            >
              {executingPower === "lock" ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Lock className="w-3.5 h-3.5" />
              )}
              Bloquear
            </button>
          </div>
          <p className="text-xs text-foreground/50 mt-2">
            <AlertTriangle className="w-3 h-3 inline mr-1" />
            Estas ações afetarão imediatamente o equipamento.
          </p>
        </div>
      </div>
    </div>
  );
}