import React, { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { toast } from "@/components/ui/use-toast";
import { Clock, Plus, Trash2, Loader2 } from "lucide-react";

const DAYS = [
  { value: "monday", label: "Segunda" },
  { value: "tuesday", label: "Terça" },
  { value: "wednesday", label: "Quarta" },
  { value: "thursday", label: "Quinta" },
  { value: "friday", label: "Sexta" },
  { value: "saturday", label: "Sábado" },
  { value: "sunday", label: "Domingo" },
];

export default function UserBlockSchedulePanel({ asset, isAdmin }) {
  const [userEmail, setUserEmail] = useState("");
  const [selectedDays, setSelectedDays] = useState([]);
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("17:00");
  const [saving, setSaving] = useState(false);
  const [blockSchedule, setBlockSchedule] = useState(asset.block_schedule || []);

  useEffect(() => {
    setBlockSchedule(Array.isArray(asset.block_schedule) ? asset.block_schedule : []);
  }, [asset.id, asset.block_schedule]);

  if (!isAdmin || !asset.registered_by_agent) {
    return null;
  }

  const handleToggleDay = (day) => {
    setSelectedDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  };

  const handleAddSchedule = async () => {
    if (!userEmail.trim()) {
      toast({ title: "Erro", description: "Digite um e-mail válido.", variant: "destructive" });
      return;
    }

    if (selectedDays.length === 0) {
      toast({ title: "Erro", description: "Selecione pelo menos um dia.", variant: "destructive" });
      return;
    }

    if (startTime >= endTime) {
      toast({ title: "Erro", description: "A hora de início deve ser anterior à hora de fim.", variant: "destructive" });
      return;
    }

    setSaving(true);
    try {
      const newSchedule = {
        user_email: userEmail,
        days: selectedDays,
        start_time: startTime,
        end_time: endTime,
      };

      const updated = [...blockSchedule, newSchedule];
      await base44.entities.Asset.update(asset.id, { block_schedule: updated });
      setBlockSchedule(updated);

      toast({ title: "Sucesso", description: "Bloqueio de usuário adicionado com sucesso." });
      setUserEmail("");
      setSelectedDays([]);
      setStartTime("09:00");
      setEndTime("17:00");
    } catch (err) {
      toast({ title: "Erro", description: err.message || "Tente novamente.", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveSchedule = async (index) => {
    if (!window.confirm("Remover este agendamento?")) return;

    setSaving(true);
    try {
      const updated = blockSchedule.filter((_, i) => i !== index);
      await base44.entities.Asset.update(asset.id, { block_schedule: updated });
      setBlockSchedule(updated);
      toast({ title: "Sucesso", description: "Agendamento removido." });
    } catch (err) {
      toast({ title: "Erro", description: err.message || "Tente novamente.", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <h4 className="text-xs font-heading font-bold text-foreground/60 uppercase tracking-wider mb-3">
        Bloqueio de Usuário por Horário
      </h4>
      <div className="space-y-3">
        {/* Add Schedule */}
        <div className="rounded-lg border border-border p-4 bg-card">
          <div className="space-y-3">
            {/* Email Input */}
            <div>
              <label className="text-xs font-semibold text-foreground/70 mb-1 block">E-mail do Usuário</label>
              <input
                type="email"
                value={userEmail}
                onChange={(e) => setUserEmail(e.target.value)}
                placeholder="usuario@empresa.com"
                className="w-full px-3 py-2 rounded-md border border-border bg-background text-sm text-foreground placeholder-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary"
                disabled={saving}
              />
            </div>

            {/* Days Selection */}
            <div>
              <label className="text-xs font-semibold text-foreground/70 mb-2 block">Dias da Semana</label>
              <div className="grid grid-cols-4 gap-2">
                {DAYS.map((day) => (
                  <button
                    key={day.value}
                    onClick={() => handleToggleDay(day.value)}
                    disabled={saving}
                    className={`px-2 py-1.5 rounded-md text-xs font-medium transition-colors ${
                      selectedDays.includes(day.value)
                        ? "bg-primary text-primary-foreground"
                        : "bg-secondary text-foreground/70 hover:bg-secondary/80"
                    } disabled:opacity-50`}
                  >
                    {day.label.substring(0, 3)}
                  </button>
                ))}
              </div>
            </div>

            {/* Time Range */}
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-xs font-semibold text-foreground/70 mb-1 block">Início</label>
                <input
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-full px-3 py-2 rounded-md border border-border bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                  disabled={saving}
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-foreground/70 mb-1 block">Fim</label>
                <input
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="w-full px-3 py-2 rounded-md border border-border bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                  disabled={saving}
                />
              </div>
            </div>

            {/* Add Button */}
            <button
              onClick={handleAddSchedule}
              disabled={saving}
              className="w-full px-3 py-2 rounded-md bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2"
            >
              {saving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Salvando...
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4" />
                  Adicionar Bloqueio
                </>
              )}
            </button>
          </div>
        </div>

        {/* Existing Schedules */}
        {blockSchedule.length > 0 && (
          <div className="space-y-2">
            <h5 className="text-xs font-semibold text-foreground/70">Agendamentos Ativos</h5>
            {blockSchedule.map((schedule, idx) => (
              <div key={idx} className="rounded-lg border border-border p-3 bg-secondary/20">
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-foreground truncate">{schedule.user_email}</p>
                    <p className="text-xs text-foreground/60 mt-0.5">
                      {schedule.days.map((d) => DAYS.find((day) => day.value === d)?.label).join(", ")}
                    </p>
                    <p className="text-xs text-foreground/60">
                      <Clock className="w-3 h-3 inline mr-1" />
                      {schedule.start_time} - {schedule.end_time}
                    </p>
                  </div>
                  <button
                    onClick={() => handleRemoveSchedule(idx)}
                    disabled={saving}
                    className="p-1.5 rounded-md hover:bg-destructive/10 text-destructive transition-colors disabled:opacity-50"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {blockSchedule.length === 0 && (
          <p className="text-xs text-foreground/50 text-center py-2">Nenhum bloqueio configurado</p>
        )}
      </div>
    </div>
  );
}
