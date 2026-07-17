import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { KeyRound, Loader2, Search } from "lucide-react";
import VaultCard from "@/components/tecin/VaultCard";

export default function MeuCofre() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const [credentials, setCredentials] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  const loadCredentials = async () => {
    setLoading(true);
    try {
      const list = await base44.entities.CredentialVault.list("-created_date", 200);
      setCredentials(list);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadCredentials(); }, []);

  const filtered = credentials.filter((c) => {
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      (c.title || "").toLowerCase().includes(q) ||
      (c.username || "").toLowerCase().includes(q) ||
      (c.client_name || "").toLowerCase().includes(q)
    );
  });

  return (
    <div>
      <div className="mb-6">
        <div className="font-mono-tech text-xs text-primary tracking-widest mb-1">// COFRE</div>
        <h1 className="text-2xl font-heading font-bold text-foreground flex items-center gap-2">
          <KeyRound className="w-6 h-6 text-primary" />
          Meu Cofre de Senhas
        </h1>
        <p className="text-sm text-foreground/60 mt-1">
          {isAdmin
            ? "Todas as credenciais cadastradas no sistema."
            : "Credenciais compartilhadas com você. Cada visualização é registrada para auditoria."}
        </p>
      </div>

      {/* Search */}
      <div className="relative mb-6">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-foreground/40" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar por título, usuário ou empresa..."
          className="w-full rounded-md border border-input bg-background pl-10 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors"
        />
      </div>

      {loading ? (
        <div className="text-center py-12 text-foreground/50 flex items-center justify-center gap-2">
          <Loader2 className="w-5 h-5 animate-spin" /> Carregando credenciais...
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-16">
          <KeyRound className="w-12 h-12 text-foreground/20 mx-auto mb-3" />
          <p className="text-sm text-foreground/50">
            {search ? "Nenhuma credencial encontrada para a busca." : "Nenhuma credencial compartilhada com você no momento."}
          </p>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {filtered.map((cred) => (
            <VaultCard key={cred.id} credential={cred} showClient={isAdmin} />
          ))}
        </div>
      )}
    </div>
  );
}