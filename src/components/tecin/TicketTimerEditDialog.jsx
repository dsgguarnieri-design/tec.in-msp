import React, { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { toast } from "@/components/ui/use-toast";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Loader2 } from "lucide-react";

function formatTotal(totalMinutes) {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return m === 0 ? `${h}h` : `${h}h${String(m).padStart(2, "0")}`;
}

function billableLabel(totalMinutes) {
  if (totalMinutes <= 0) return "0h";
  const billable = totalMinutes <= 60 ? 60 : Math.ceil(totalMinutes / 30) * 30;
  return formatTotal(billable);
}

export default function TicketTimerEditDialog({ open, onOpenChange, ticket, baseMs }) {
  const [hours, setHours] = useState("0");
  const [minutes, setMinutes] = useState("0");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    const total = Math.max(0, Math.round((baseMs || 0) / 60000));
    setHours(String(Math.floor(total / 60)));
    setMinutes(String(total % 60));
  }, [open, baseMs]);

  const totalMinutes = Math.max(0, (Number(hours) || 0) * 60 + (Number(minutes) || 0));

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await base44.functions.invoke("updateTicketTimer", {
        ticketId: ticket.id,
        action: "set_time",
        total_minutes: totalMinutes,
      });
      if (res.data?.error) throw new Error(res.data.error);
      toast({ title: "Tempo do atendimento atualizado" });
      onOpenChange(false);
    } catch (err) {
      const msg = err?.response?.data?.error || err?.message || "Tente novamente.";
      toast({ title: "Erro ao editar tempo", description: msg, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Editar tempo do atendimento</DialogTitle>
          <DialogDescription>
            Ajuste as horas usadas no chamado {ticket.ticket_number || ""}. O tempo faturável é recalculado automaticamente.
          </DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-3 py-2">
          <div className="space-y-1.5">
            <Label htmlFor="timer-hours">Horas</Label>
            <Input
              id="timer-hours"
              type="number"
              min="0"
              step="1"
              value={hours}
              onChange={(e) => setHours(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="timer-minutes">Minutos</Label>
            <Input
              id="timer-minutes"
              type="number"
              min="0"
              max="59"
              step="1"
              value={minutes}
              onChange={(e) => setMinutes(e.target.value)}
            />
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          Total: {formatTotal(totalMinutes)} · Faturável: {billableLabel(totalMinutes)}
        </p>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancelar
          </Button>
          <Button onClick={handleSave} disabled={saving}>
            {saving && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
            Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}