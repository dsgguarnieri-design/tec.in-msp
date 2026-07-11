import React, { useMemo, useState } from "react";
import { Search, Shield, User as UserIcon, Mail, CalendarDays } from "lucide-react";
import { formatDate } from "@/utils/formatDate";

const ROLE_CONFIG = {
  admin: { label: "Administrador", className: "bg-primary/10 text-primary border-primary/20" },
  gestor: { label: "Gestor", className: "bg-blue-100 text-blue-700 border-blue-200" },
  user: { label: "Usuário", className: "bg-secondary text-foreground/60 border-border" },
};

function getInitials(name, email) {
  const source = name || email || "?";
  const parts = source.trim().split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  return source.slice(0, 2).toUpperCase();
}

export default function UserPicker({ users, selectedUserId, onSelect }) {
  const [search, setSearch] = useState("");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter((u) =>
      (u.full_name || "").toLowerCase().includes(q) ||
      (u.email || "").toLowerCase().includes(q) ||
      (u.role || "").toLowerCase().includes(q)
    );
  }, [users, search]);

  return (
    <div className="bg-white rounded-xl border border-border p-6 mb-6">
      <label className="block text-xs font-semibold text-foreground/70 mb-1.5">Usuário</label>
      <div className="relative mb-3">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-foreground/40" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar por nome, e-mail ou perfil..."
          className="w-full rounded-md border border-input bg-background pl-9 pr-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors"
        />
      </div>
      <div className="max-h-72 overflow-y-auto space-y-1.5 pr-1">
        {filtered.length === 0 ? (
          <p className="text-xs text-foreground/40 text-center py-4">Nenhum usuário encontrado.</p>
        ) : filtered.map((u) => {
          const isSelected = u.id === selectedUserId;
          const role = ROLE_CONFIG[u.role] || ROLE_CONFIG.user;
          return (
            <button
              key={u.id}
              onClick={() => onSelect(u.id)}
              className={`w-full flex items-center gap-3 rounded-lg border p-3 text-left transition-colors ${
                isSelected
                  ? "border-primary bg-primary/5 ring-1 ring-primary/20"
                  : "border-border hover:border-primary/30 hover:bg-secondary/30"
              }`}
            >
              <div className={`w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold shrink-0 ${
                isSelected ? "bg-primary text-white" : "bg-secondary text-foreground/60"
              }`}>
                {getInitials(u.full_name, u.email)}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-semibold text-foreground truncate">
                    {u.full_name || "Sem nome"}
                  </span>
                  <span className={`inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded-full font-medium border ${role.className}`}>
                    {u.role === "admin" ? <Shield className="w-2.5 h-2.5" /> : <UserIcon className="w-2.5 h-2.5" />}
                    {role.label}
                  </span>
                </div>
                <div className="flex items-center gap-3 text-xs text-foreground/50 mt-0.5">
                  <span className="inline-flex items-center gap-1 truncate">
                    <Mail className="w-3 h-3 shrink-0" />
                    {u.email}
                  </span>
                  {u.created_date && (
                    <span className="inline-flex items-center gap-1 shrink-0">
                      <CalendarDays className="w-3 h-3" />
                      {formatDate(u.created_date)}
                    </span>
                  )}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}