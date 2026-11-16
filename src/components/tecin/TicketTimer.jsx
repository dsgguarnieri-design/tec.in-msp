import React, { useState, useEffect, useRef } from "react";
import { base44 } from "@/api/base44Client";
import { toast } from "@/components/ui/use-toast";
import { Play, Pause, CheckCircle, Timer as TimerIcon, Loader2, Pencil } from "lucide-react";
import { toUTCTime } from "@/utils/formatDate";
import { useAuth } from "@/lib/AuthContext";
import TicketTimerEditDialog from "@/components/tecin/TicketTimerEditDialog";

function formatDuration(ms) {
  if (!ms || ms < 0) ms = 0;
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const pad = (n) => String(n).padStart(2, "0");
  return `${pad(hours)}:${pad(minutes)}`;
}

function formatBillable(ms) {
  if (!ms || ms <= 0) return "0h";
  const hours = ms / 3600000;
  const h = Math.floor(hours);
  const half = (hours - h) >= 0.5;
  return half ? `${h + 0.5}h` : `${h}h`;
}

export default function TicketTimer({ ticket }) {
  const [actionLoading, setActionLoading] = useState(false);
  const [tick, setTick] = useState(0);
  const intervalRef = useRef(null);

  const timerStatus = ticket.timer_status || "idle";
  const accumulated = ticket.timer_accumulated_ms || 0;
  const startedAt = ticket.timer_started_at ? toUTCTime(ticket.timer_started_at) : null;
  const totalTime = ticket.service_total_time_ms || 0;

  const billableTime = ticket.billable_time_ms || 0;

  const isRunning = timerStatus === "running";

  const { user } = useAuth();
  const canEditTime = user?.role === "admin";
  const [editOpen, setEditOpen] = useState(false);

  useEffect(() => {
    if (isRunning) {
      intervalRef.current = setInterval(() => setTick((t) => t + 1), 1000);
    } else {
      clearInterval(intervalRef.current);
    }
    return () => clearInterval(intervalRef.current);
  }, [isRunning]);

  // eslint-disable-next-line no-unused-vars
  const _ = tick;

  const currentElapsed = isRunning && startedAt ? accumulated + (Date.now() - startedAt) : accumulated;
  const displayTime = timerStatus === "completed" ? totalTime : currentElapsed;

  const handleAction = async (action, successMsg) => {
    setActionLoading(true);
    try {
      const res = await base44.functions.invoke("updateTicketTimer", { ticketId: ticket.id, action });
      if (res.data?.error) throw new Error(res.data.error);
      if (res.data?.ticket) {
        toast({ title: successMsg });
      }
    } catch (err) {
      const errorMsg = err?.response?.data?.error || err?.message || "Tente novamente.";
      toast({ title: "Erro no cronômetro", description: errorMsg, variant: "destructive" });
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <>
    <div className="flex items-center gap-2 shrink-0">
      <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md font-mono-tech text-sm font-bold tabular-nums ${
        timerStatus === "completed" ? "bg-green-100 text-green-700" :
        isRunning ? "bg-primary/10 text-primary" :
        timerStatus === "paused" ? "bg-orange-100 text-orange-700" :
        "bg-secondary text-foreground/50"
      }`}>
        <TimerIcon className="w-3.5 h-3.5" />
        {formatDuration(displayTime)}
      </div>

      <div className="flex items-center gap-1">
        {actionLoading ? (
          <Loader2 className="w-4 h-4 animate-spin text-foreground/40" />
        ) : timerStatus === "completed" ? (
          <span className="inline-flex items-center gap-1.5 text-xs text-green-600 font-semibold px-2">
            <CheckCircle className="w-4 h-4" />
            Faturável: {formatBillable(billableTime)}
          </span>
        ) : (
          <>
            {timerStatus === "idle" && (
              <button
                onClick={() => handleAction("start", "Cronômetro iniciado")}
                title="Iniciar"
                className="p-1.5 rounded-md bg-primary text-white hover:bg-primary/90 transition-colors"
              >
                <Play className="w-3.5 h-3.5" />
              </button>
            )}
            {isRunning && (
              <button
                onClick={() => handleAction("pause", "Cronômetro pausado")}
                title="Pausar"
                className="p-1.5 rounded-md bg-orange-500 text-white hover:bg-orange-600 transition-colors"
              >
                <Pause className="w-3.5 h-3.5" />
              </button>
            )}
            {timerStatus === "paused" && (
              <>
                <button
                  onClick={() => handleAction("resume", "Cronômetro retomado")}
                  title="Continuar"
                  className="p-1.5 rounded-md bg-primary text-white hover:bg-primary/90 transition-colors"
                >
                  <Play className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => handleAction("finish", "Atendimento concluído")}
                  title="Concluir"
                  className="p-1.5 rounded-md bg-green-600 text-white hover:bg-green-700 transition-colors"
                >
                  <CheckCircle className="w-3.5 h-3.5" />
                </button>
              </>
            )}
            {isRunning && (
              <button
                onClick={() => handleAction("finish", "Atendimento concluído")}
                title="Concluir"
                className="p-1.5 rounded-md bg-green-600 text-white hover:bg-green-700 transition-colors"
              >
                <CheckCircle className="w-3.5 h-3.5" />
              </button>
            )}
          </>
        )}
      </div>

      {canEditTime && !actionLoading && (
        <button
          onClick={() => setEditOpen(true)}
          title="Editar horas do atendimento"
          className="p-1.5 rounded-md bg-secondary text-foreground/60 hover:text-foreground transition-colors"
        >
          <Pencil className="w-3.5 h-3.5" />
        </button>
      )}
    </div>

    <TicketTimerEditDialog
      open={editOpen}
      onOpenChange={setEditOpen}
      ticket={ticket}
      baseMs={timerStatus === "completed" ? totalTime : currentElapsed}
    />
    </>
  );
}