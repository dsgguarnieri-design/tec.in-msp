import React, { useEffect, useMemo, useState } from "react";
import { base44 } from "@/api/base44Client";
import { toast } from "@/components/ui/use-toast";
import { Clock, Plus, Trash2, Loader2, UserRound } from "lucide-react";

const DAYS = [
  { value: "monday", label: "Segunda" },
  { value: "tuesday", label: "Terça" },
  { value: "wednesday", label: "Quarta" },
  { value: "thursday", label: "Quinta" },
  { value: "friday", label: "Sexta" },
  { value: "saturday", label: "Sábado" },
  { value: "sunday", label: "Domingo" },
];

const TIME_24H_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

function sanitizeTimeInput(value) {
  return String(value || "")
    .replace(/[^0-9:]/g, "")
    .slice(0, 5);
}

function normalizeTimeInput(value) {
  const cleaned = sanitizeTimeInput(value);
  const match = cleaned.match(/^(\d{1,2}):(\d{1,2})$/);
  if (match) return `${match[1].padStart(2, "0")}:${match[2].padStart(2, "0")}`;

  const digits = cleaned.replace(/:/g, "");
  if (digits.length === 3) return `0${digits[0]}:${digits.slice(1)}`;
  if (digits.length === 4) return `${digits.slice(0, 2)}:${digits.slice(2)}`;
  return cleaned;
}

export default function UserBlockSchedulePanel({ asset, isAdmin }) {
  const [windowsAccount, setWindowsAccount] = useState("");
  const [selectedDays, setSelectedDays] = useState([]);
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("17:00");
  const [saving, setSaving] = useState(false);
  const [blockSchedule, setBlockSchedule] = useState(asset.block_schedule || []);

  const registeredUsers = useMemo(() => {
    const byAccount = new Map();
    const addUser = (entry) => {
      const account = typeof entry === "string"
        ? entry.trim()
        : String(entry?.account || entry?.username || entry?.name || "").trim();
      if (!account) return;

      const key = account.toLowerCase();
      const fallbackName = account.split("\\").pop();
      const displayName = typeof entry === "object"
        ? String(entry?.full_name || entry?.display_name || fallbackName || account).trim()
        : fallbackName || account;

      if (!byAccount.has(key)) {
        byAccount.set(key, { account, displayName });
      }
    };

    (Array.isArray(asset.local_users) ? asset.local_users : []).forEach(addUser);
    addUser(asset.logged_in_user);

    return Array.from(byAccount.values()).sort((a, b) =>
      a.displayName.localeCompare(b.displayName, "pt-BR")
    );
  }, [asset.local_users, asset.logged_in_user]);

  useEffect(() => {
    setBlockSchedule(Array.isArray(asset.block_schedule) ? asset.block_schedule : []);
    setWindowsAccount("");
  }, [asset.id, asset.block_schedule]);

  if (!isAdmin || !asset.registered_by_agent) {
    return null;
  }

  const handleToggleDay = (day) => {
    setSelectedDays((prev) =>
      prev.includes(day) ? prev.filter((value) => value !== day) : [...prev, day]
    );
  };

  const handleAddSchedule = async () => {
    if (!windowsAccount.trim()) {
      toast({
        title: "Erro",
        description: "Selecione um usuário Windows da máquina.",
        variant: "destructive",
      });
      return;
    }

    if (selectedDays.length === 0) {
      toast({ title: "Erro", description: "Selecione pelo menos um dia.", variant: "destructive" });
      return;
    }

    const normalizedStart = normalizeTimeInput(startTime);
    const normalizedEnd = normalizeTimeInput(endTime);
    if (!TIME_24H_PATTERN.test(normalizedStart) || !TIME_24H_PATTERN.test(normalizedEnd)) {
      toast({
        title: "Erro",
        description: "Informe os horários no formato 24 horas (HH:mm).",
        variant: "destructive",
      });
      return;
    }

    if (normalizedStart === normalizedEnd) {
      toast({
        title: "Erro",
        description: "Os horários de início e fim precisam ser diferentes.",
        variant: "destructive",
      });
      return;
    }

    setSaving(true);
    try {
      const selectedUser = registeredUsers.find((user) => user.account === windowsAccount);
      const newSchedule = {
        windows_account: windowsAccount,
        user_display_name: selectedUser?.displayName || windowsAccount,
        // Mantido para compatibilidade com agentes e agendamentos anteriores.
        user_email: windowsAccount,
        days: selectedDays,
        start_time: normalizedStart,
        end_time: normalizedEnd,
      };

      const updated = [...blockSchedule, newSchedule];
      await base44.entities.Asset.update(asset.id, { block_schedule: updated });
      setBlockSchedule(updated);

      toast({ title: "Sucesso", description: "Bloqueio de usuário adicionado com sucesso." });
      setWindowsAccount("");
      setSelectedDays([]);
      setStartTime("09:00");
      setEndTime("17:00");
    } catch (error) {
      toast({ title: "Erro", description: error.message || "Tente novamente.", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveSchedule = async (index) => {
    if (!window.confirm("Remover este agendamento?")) return;

    setSaving(true);
    try {
      const updated = blockSchedule.filter((_, itemIndex) => itemIndex !== index);
      await base44.entities.Asset.update(asset.id, { block_schedule: updated });
      setBlockSchedule(updated);
      toast({ title: "Sucesso", description: "Agendamento removido." });
    } catch (error) {
      toast({ title: "Erro", description: error.message || "Tente novamente.", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <h4 className="mb-3 text-xs font-heading font-bold uppercase tracking-wider text-foreground/60">
        Bloqueio de Usuário por Horário
      </h4>

      <div className="space-y-3">
        <div className="rounded-lg border border-border bg-card p-4">
          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-foreground/70">
                Usuário Windows da máquina
              </label>
              <select
                value={windowsAccount}
                onChange={(event) => setWindowsAccount(event.target.value)}
                className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                disabled={saving || registeredUsers.length === 0}
              >
                <option value="">Selecione um usuário detectado</option>
                {registeredUsers.map((user) => (
                  <option key={user.account.toLowerCase()} value={user.account}>
                    {user.displayName} — {user.account}
                  </option>
                ))}
              </select>

              {registeredUsers.length === 0 ? (
                <p className="mt-1.5 text-xs text-amber-600">
                  Nenhum usuário foi detectado. Atualize o agente deste ativo para carregar as contas da máquina.
                </p>
              ) : (
                <p className="mt-1.5 flex items-center gap-1 text-xs text-foreground/50">
                  <UserRound className="h-3 w-3" />
                  Contas coletadas automaticamente pelo agente.
                </p>
              )}
            </div>

            <div>
              <label className="mb-2 block text-xs font-semibold text-foreground/70">Dias da Semana</label>
              <div className="grid grid-cols-4 gap-2">
                {DAYS.map((day) => (
                  <button
                    key={day.value}
                    type="button"
                    onClick={() => handleToggleDay(day.value)}
                    disabled={saving}
                    className={`rounded-md px-2 py-1.5 text-xs font-medium transition-colors ${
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

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-foreground/70">Início</label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={5}
                  placeholder="18:00"
                  value={startTime}
                  onChange={(event) => setStartTime(sanitizeTimeInput(event.target.value))}
                  onBlur={() => setStartTime(normalizeTimeInput(startTime))}
                  className="w-full rounded-md border border-border bg-background px-3 py-2 font-mono text-sm tabular-nums text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                  disabled={saving}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-foreground/70">Fim</label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={5}
                  placeholder="07:00"
                  value={endTime}
                  onChange={(event) => setEndTime(sanitizeTimeInput(event.target.value))}
                  onBlur={() => setEndTime(normalizeTimeInput(endTime))}
                  className="w-full rounded-md border border-border bg-background px-3 py-2 font-mono text-sm tabular-nums text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                  disabled={saving}
                />
              </div>
            </div>

            <p className="text-xs text-foreground/50">
              Use o formato 24 horas. Se o fim for menor que o início, o bloqueio termina no dia seguinte
              (ex.: 18:00–07:00).
            </p>

            <button
              type="button"
              onClick={handleAddSchedule}
              disabled={saving || registeredUsers.length === 0}
              className="flex w-full items-center justify-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Salvando...
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4" />
                  Adicionar Bloqueio
                </>
              )}
            </button>
          </div>
        </div>

        {blockSchedule.length > 0 && (
          <div className="space-y-2">
            <h5 className="text-xs font-semibold text-foreground/70">Agendamentos Ativos</h5>
            {blockSchedule.map((schedule, index) => {
              const account = schedule.windows_account || schedule.user_email;
              const displayName = schedule.user_display_name || account;
              const days = Array.isArray(schedule.days) ? schedule.days : [];

              return (
                <div key={`${account}-${index}`} className="rounded-lg border border-border bg-secondary/20 p-3">
                  <div className="mb-2 flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-foreground">{displayName}</p>
                      {displayName !== account && (
                        <p className="truncate text-xs text-foreground/50">{account}</p>
                      )}
                      <p className="mt-0.5 text-xs text-foreground/60">
                        {days.map((value) => DAYS.find((day) => day.value === value)?.label || value).join(", ")}
                      </p>
                      <p className="text-xs text-foreground/60">
                        <Clock className="mr-1 inline h-3 w-3" />
                        {schedule.start_time} - {schedule.end_time}
                        {schedule.start_time > schedule.end_time ? " (dia seguinte)" : ""}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveSchedule(index)}
                      disabled={saving}
                      aria-label={`Remover bloqueio de ${displayName}`}
                      className="rounded-md p-1.5 text-destructive transition-colors hover:bg-destructive/10 disabled:opacity-50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {blockSchedule.length === 0 && (
          <p className="py-2 text-center text-xs text-foreground/50">Nenhum bloqueio configurado</p>
        )}
      </div>
    </div>
  );
}
