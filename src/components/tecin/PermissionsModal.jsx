import React, { useState, useEffect, useMemo } from "react";
import { base44 } from "@/api/base44Client";
import { toast } from "@/components/ui/use-toast";
import { X, Loader2, Save, ShieldCheck, RotateCcw } from "lucide-react";
import {
  PERMISSION_CATALOG,
  ROLE_DEFAULTS,
} from "@/utils/permissions";

// Estado tri-estado por permissão:
// "default" -> segue o padrão do perfil
// "on"       -> forçado a permitir
// "off"      -> forçado a bloquear

function TriState({ value, onChange, effectiveOn }) {
  const options = [
    { v: "default", label: "Padrão", cls: "text-foreground/60 border-border hover:bg-secondary" },
    { v: "on", label: "Sim", cls: "text-green-700 border-green-500 bg-green-50" },
    { v: "off", label: "Não", cls: "text-destructive border-destructive bg-destructive/5" },
  ];
  return (
    <div className="inline-flex rounded-md border border-border overflow-hidden shrink-0">
      {options.map((opt) => (
        <button
          key={opt.v}
          type="button"
          onClick={() => onChange(opt.v)}
          className={`text-[11px] font-semibold px-2.5 py-1 border-l first:border-l-0 transition-colors ${
            value === opt.v ? opt.cls : "text-foreground/50 border-transparent hover:bg-secondary"
          }`}
        >
          {opt.label}
        </button>
      ))}
      <span
        className={`flex items-center px-1.5 text-[10px] font-bold ${
          effectiveOn ? "text-green-600" : "text-foreground/30"
        }`}
        title={effectiveOn ? "Resultado efetivo: permitido" : "Resultado efetivo: bloqueado"}
      >
        {effectiveOn ? "●" : "○"}
      </span>
    </div>
  );
}

// Seletor de nível de acesso para módulos com leitura + escrita.
// Levels: default | blocked | view | edit
const LEVEL_LABEL = {
  default: "Padrão",
  blocked: "Bloquear",
  view: "Visualizar",
  edit: "Editar",
};

function LevelSelector({ level, onChange, effRead, effWrite }) {
  const options = [
    { v: "default", cls: "text-foreground/60 border-border hover:bg-secondary" },
    { v: "blocked", cls: "text-destructive border-destructive bg-destructive/5" },
    { v: "view", cls: "text-blue-700 border-blue-500 bg-blue-50" },
    { v: "edit", cls: "text-green-700 border-green-500 bg-green-50" },
  ];
  const badge = !effRead
    ? { txt: "Sem acesso", cls: "text-foreground/40" }
    : effWrite
      ? { txt: "Leitura + Edição", cls: "text-green-600" }
      : { txt: "Somente leitura", cls: "text-blue-600" };
  return (
    <div className="flex items-center justify-end gap-2">
      <div className="inline-flex rounded-md border border-border overflow-hidden shrink-0">
        {options.map((opt) => (
          <button
            key={opt.v}
            type="button"
            onClick={() => onChange(opt.v)}
            className={`text-[11px] font-semibold px-2.5 py-1 border-l first:border-l-0 transition-colors ${
              level === opt.v ? opt.cls : "text-foreground/50 border-transparent hover:bg-secondary"
            }`}
          >
            {LEVEL_LABEL[opt.v]}
          </button>
        ))}
      </div>
      <span className={`text-[10px] font-bold shrink-0 ${badge.cls}`} title="Resultado efetivo">
        {badge.txt}
      </span>
    </div>
  );
}

// Agrupa as permissões de um módulo em: par (read+write) e demais.
function splitGroup(group) {
  const read = group.permissions.find((p) => p.key === `${group.module}.read`);
  const write = group.permissions.find((p) => p.key === `${group.module}.write`);
  const pair = read && write ? { read, write } : null;
  const others = group.permissions.filter(
    (p) => !pair || (p.key !== pair.read.key && p.key !== pair.write.key)
  );
  return { pair, others };
}

function getLevel(states, pair) {
  const rs = states[pair.read.key];
  const ws = states[pair.write.key];
  if (rs === "off") return "blocked";
  if (ws === "on") return "edit";
  if (rs === "on") return "view";
  return "default";
}

function setLevel(states, pair, level) {
  const next = { ...states };
  if (level === "default") {
    next[pair.read.key] = "default";
    next[pair.write.key] = "default";
  } else if (level === "blocked") {
    next[pair.read.key] = "off";
    next[pair.write.key] = "off";
  } else if (level === "view") {
    next[pair.read.key] = "on";
    next[pair.write.key] = "off";
  } else if (level === "edit") {
    next[pair.read.key] = "on";
    next[pair.write.key] = "on";
  }
  return next;
}

export default function PermissionsModal({ user, onClose, onSaved }) {
  const [states, setStates] = useState({});
  const [saving, setSaving] = useState(false);

  const isAdmin = user?.role === "admin";
  const roleDefaults = useMemo(
    () => (user ? ROLE_DEFAULTS[user.role] || ROLE_DEFAULTS.user : {}),
    [user]
  );

  useEffect(() => {
    if (!user) return;
    const next = {};
    const overrides = user.permissions || {};
    for (const group of PERMISSION_CATALOG) {
      for (const perm of group.permissions) {
        if (perm.key in overrides && typeof overrides[perm.key] === "boolean") {
          next[perm.key] = overrides[perm.key] ? "on" : "off";
        } else {
          next[perm.key] = "default";
        }
      }
    }
    setStates(next);
  }, [user]);

  if (!user) return null;

  const handleChange = (key, v) => {
    setStates((prev) => ({ ...prev, [key]: v }));
  };

  const handleLevelChange = (pair, level) => {
    setStates((prev) => setLevel(prev, pair, level));
  };

  const handleResetAll = () => {
    const next = {};
    for (const group of PERMISSION_CATALOG) {
      for (const perm of group.permissions) next[perm.key] = "default";
    }
    setStates(next);
  };

  const hasOverrides = Object.values(states).some((v) => v !== "default");

  const handleSave = async () => {
    setSaving(true);
    try {
      const permissions = {};
      for (const [key, v] of Object.entries(states)) {
        if (v === "on") permissions[key] = true;
        else if (v === "off") permissions[key] = false;
      }
      const res = await base44.functions.invoke("updateUser", {
        userId: user.id,
        permissions,
      });
      if (res.data?.error) throw new Error(res.data.error);
      toast({
        title: "Autorizações salvas",
        description: `Permissões de ${user.email} atualizadas.`,
      });
      onSaved?.();
      onClose?.();
    } catch (err) {
      toast({
        title: "Erro ao salvar permissões",
        description: err.message || "Tente novamente.",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/40 backdrop-blur-sm px-4 py-6"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] bg-card rounded-2xl border border-border shadow-xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-border shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-primary shrink-0" />
              <h3 className="text-lg font-heading font-bold text-foreground truncate">
                Autorizações de Acesso
              </h3>
            </div>
            <p className="text-xs text-foreground/50 truncate mt-0.5">
              {user.display_name || user.full_name || user.email} ·{" "}
              <span className="capitalize">
                {user.role === "admin" ? "Administrador" : user.role === "gestor" ? "Gestor" : user.role === "tecnico" ? "Técnico" : "Usuário"}
              </span>
            </p>
          </div>
          <button onClick={onClose} className="p-2 rounded-md hover:bg-secondary transition-colors shrink-0">
            <X className="w-5 h-5 text-foreground/50" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {isAdmin ? (
            <div className="flex items-start gap-3 rounded-lg bg-primary/5 border border-primary/20 px-4 py-3">
              <ShieldCheck className="w-4 h-4 text-primary mt-0.5 shrink-0" />
              <p className="text-sm text-foreground/70">
                Este usuário é <strong>Administrador</strong> e possui acesso total (master).
                As permissões não podem ser limitadas para administradores.
              </p>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs text-foreground/60">
                  Defina o nível de cada recurso: <strong>Visualizar</strong> (só vê),{" "}
                  <strong>Editar</strong> (vê e edita) ou <strong>Bloquear</strong>.
                </p>
                {hasOverrides && (
                  <button
                    type="button"
                    onClick={handleResetAll}
                    className="inline-flex items-center gap-1 text-xs text-foreground/60 hover:text-primary transition-colors shrink-0"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Restaurar padrão
                  </button>
                )}
              </div>

              {PERMISSION_CATALOG.map((group) => {
                const { pair, others } = splitGroup(group);
                return (
                  <div key={group.module} className="rounded-lg border border-border overflow-hidden">
                    <div className="px-4 py-2 bg-secondary/40 border-b border-border">
                      <h4 className="text-xs font-heading font-bold text-foreground/70 uppercase tracking-wide">
                        {group.label}
                      </h4>
                    </div>
                    <div className="divide-y divide-border">
                      {pair && (
                        <div className="flex items-center justify-between gap-3 px-4 py-2.5">
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-foreground">Nível de acesso</div>
                            <div className="text-[11px] text-foreground/50 truncate">
                              Visualizar, editar ou bloquear este recurso
                            </div>
                          </div>
                          <LevelSelector
                            level={getLevel(states, pair)}
                            onChange={(lvl) => handleLevelChange(pair, lvl)}
                            effRead={
                              states[pair.read.key] === "on" ||
                              (states[pair.read.key] === "default" && roleDefaults[pair.read.key])
                            }
                            effWrite={
                              states[pair.write.key] === "on" ||
                              (states[pair.write.key] === "default" && roleDefaults[pair.write.key])
                            }
                          />
                        </div>
                      )}
                      {others.map((perm) => {
                        const v = states[perm.key] || "default";
                        const effectiveOn = v === "on" || (v === "default" && roleDefaults[perm.key]);
                        return (
                          <div key={perm.key} className="flex items-center justify-between gap-3 px-4 py-2.5">
                            <div className="min-w-0">
                              <div className="text-sm font-medium text-foreground">{perm.label}</div>
                              {perm.desc && (
                                <div className="text-[11px] text-foreground/50 truncate">{perm.desc}</div>
                              )}
                            </div>
                            <TriState
                              value={v}
                              onChange={(nv) => handleChange(perm.key, nv)}
                              effectiveOn={effectiveOn}
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 p-4 border-t border-border shrink-0">
          <span className="text-xs text-foreground/40">
            {isAdmin ? "Administrador: acesso master" : hasOverrides ? "Possui customizações" : "Segue o padrão do perfil"}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm rounded-md border border-border text-foreground/70 hover:bg-secondary transition-colors"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving || isAdmin}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm rounded-md bg-primary text-white font-semibold hover:bg-primary/90 transition-colors disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              {saving ? "Salvando..." : "Salvar"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}