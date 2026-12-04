import React, { useState, useEffect } from "react";
import {
  CheckCircle2,
  ClipboardList,
  MessageCircle,
} from "lucide-react";
import { base44 } from "@/api/base44Client";

const PLATFORMS = [
  "Windows Server",
  "Linux",
  "macOS",
  "Hyper-V",
  "VMware",
  "Proxmox VE",
  "Microsoft 365",
  "Google Workspace",
  "SQL Server",
  "PostgreSQL",
  "MySQL",
  "MariaDB",
];

const SERVICES = ["Gestão de TI e suporte", "Cloud Computing", "Backup e DR"];

const DATA_RANGES = [
  "Até 100 GB",
  "100 GB – 500 GB",
  "500 GB – 1 TB",
  "1 TB – 5 TB",
  "5 TB – 10 TB",
  "Acima de 10 TB",
];

const SERVICE_FIELDS = {
  "Backup e DR": {
    platforms: PLATFORMS,
    platformLabel: "Plataforma para backup",
    platformPlaceholder: "Selecione uma plataforma",
    showVolume: true,
    volumeLabel: "Volume de dados",
    showHosts: true,
    hostsLabel: "Número de hosts/dispositivos",
    hostsPlaceholder: "Ex: 15",
    detailsPlaceholder: "Conte-nos sobre sua infraestrutura, requisitos especiais, retenção desejada, etc.",
  },
  "Cloud Computing": {
    platforms: [
      "Licenciamento Microsoft 365 (CSP)",
      "E-mail corporativo (Exchange Online)",
      "Microsoft Teams",
      "SharePoint / OneDrive",
      "Microsoft 365 Copilot",
      "Máquinas Virtuais (Azure VMs)",
      "Azure Storage",
      "Azure SQL / Bancos de Dados",
      "Azure Backup / Site Recovery",
      "Migração completa para o Azure",
      "Ambiente híbrido (Azure Arc)",
    ],
    platformLabel: "Recursos de nuvem de interesse",
    platformPlaceholder: "Selecione o recurso",
    showVolume: true,
    volumeLabel: "Volume de dados / storage",
    showHosts: true,
    hostsLabel: "Número de servidores / usuários",
    hostsPlaceholder: "Ex: 10 servidores ou 80 usuários",
    detailsPlaceholder: "Conte-nos sobre seu ambiente atual, metas de migração e objetivos de custo.",
  },
  "Gestão de TI e suporte": {
    platforms: [],
    platformLabel: "",
    platformPlaceholder: "",
    showVolume: false,
    volumeLabel: "",
    showHosts: true,
    hostsLabel: "Número de computadores e servidores",
    hostsPlaceholder: "Ex: 20",
    detailsPlaceholder: "Conte-nos sobre sua empresa, quantas pessoas usam a TI e os principais problemas que vocês enfrentam hoje.",
  },
};

export default function QuoteForm() {
  const [form, setForm] = useState({
    service: "",
    name: "",
    email: "",
    phone: "",
    company: "",
    platform: "",
    dataRange: "",
    hosts: "",
    details: "",
  });
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const fields = SERVICE_FIELDS[form.service];

  // Pré-seleciona o serviço quando o usuário clica em um CTA de uma sub-aba da página Cloud
  useEffect(() => {
    const applyQuoteContext = (e) => {
      const { service, platform } = e.detail || {};
      if (!service) return;
      setForm((prev) => ({ ...prev, service, platform: platform || prev.platform }));
    };
    window.addEventListener("tecin:quote-context", applyQuoteContext);
    return () => window.removeEventListener("tecin:quote-context", applyQuoteContext);
  }, []);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({
      ...prev,
      [name]: value,
      ...(name === "service" ? { platform: "", dataRange: "" } : {}),
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);

    try {
      await base44.functions.invoke("sendQuoteEmail", {
        service: form.service,
        name: form.name,
        email: form.email,
        phone: form.phone,
        company: form.company,
        platform: form.platform,
        dataRange: form.dataRange,
        hosts: form.hosts,
        details: form.details,
      });
    } catch (err) {
      console.error("Erro ao enviar e-mail:", err);
    }

    const message = `*Nova solicitação de orçamento*

*Serviço de interesse:* ${form.service || "—"}
*Cliente:* ${form.name}
*Empresa:* ${form.company || "—"}
*E-mail:* ${form.email}
*Telefone:* ${form.phone}

*Plataforma / ambiente:* ${form.platform || "—"}
*Volume de dados:* ${form.dataRange || "—"}
*Número de hosts/dispositivos:* ${form.hosts || "—"}

*Detalhes adicionais:*
${form.details || "—"}`;

    const whatsappUrl = `https://wa.me/551931991671?text=${encodeURIComponent(message)}`;
    window.open(whatsappUrl, "_blank");
    setSubmitted(true);
    // Conversão REQUEST_QUOTE (Google Ads): dispara quando a solicitação de
    // orçamento é enviada com sucesso
    if (typeof window !== "undefined" && window.gtag) {
      window.gtag("event", "conversion", {
        send_to: "AW-18455806124/07kjCMzwjvocEKyBteBE",
      });
    }
    setLoading(false);
  };

  if (submitted) {
    return (
      <div className="bg-white rounded-2xl border border-border p-8 shadow-sm flex flex-col items-center justify-center text-center min-h-[500px]">
        <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mb-6">
          <CheckCircle2 className="w-8 h-8 text-primary" />
        </div>
        <h3 className="text-2xl font-heading font-bold mb-3 text-foreground">
          Solicitação enviada com sucesso!
        </h3>
        <p className="text-sm text-foreground/60 max-w-sm mb-6">
          Recebemos suas informações. Nossa equipe vai analisar seus requisitos e enviar
          uma proposta personalizada em até 1 dia útil.
        </p>
        <button
          onClick={() => {
            setSubmitted(false);
            setForm({
              service: "",
              name: "",
              email: "",
              phone: "",
              company: "",
              platform: "",
              dataRange: "",
              hosts: "",
              details: "",
            });
          }}
          className="text-sm font-semibold text-primary hover:text-primary/80 transition-colors"
        >
          Enviar nova solicitação
        </button>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl border border-border p-8 shadow-sm">
      <div className="flex items-center gap-3 mb-2">
        <ClipboardList className="w-5 h-5 text-primary" />
        <div className="font-mono-tech text-xs text-primary tracking-widest">
          // SOLICITAR ORÇAMENTO
        </div>
      </div>
      <h3 className="text-2xl font-heading font-bold mb-2 text-foreground">
        Receba uma proposta personalizada.
      </h3>
      <p className="text-sm text-foreground/60 mb-6">
        Preencha os dados abaixo e preparamos um orçamento sob medida para o seu
        projeto — com atendimento direto de um especialista.
      </p>

      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Contact info */}
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-foreground/70 mb-1.5">
              Nome *
            </label>
            <input
              type="text"
              name="name"
              required
              value={form.name}
              onChange={handleChange}
              className="w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors"
              placeholder="Seu nome"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-foreground/70 mb-1.5">
              Empresa
            </label>
            <input
              type="text"
              name="company"
              value={form.company}
              onChange={handleChange}
              className="w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors"
              placeholder="Nome da empresa"
            />
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-foreground/70 mb-1.5">
              E-mail *
            </label>
            <input
              type="email"
              name="email"
              required
              value={form.email}
              onChange={handleChange}
              className="w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors"
              placeholder="email@empresa.com"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-foreground/70 mb-1.5">
              Telefone / WhatsApp *
            </label>
            <input
              type="tel"
              name="phone"
              required
              value={form.phone}
              onChange={handleChange}
              className="w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors"
              placeholder="+55 (00) 00000-0000"
            />
          </div>
        </div>

        {/* Technical info */}
        <div className="pt-2 border-t border-border">
          <div className="font-mono-tech text-xs text-foreground/40 mb-4 mt-2">
            // DETALHES DO PROJETO
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-foreground/70 mb-1.5">
            Serviço de interesse *
          </label>
          <select
            name="service"
            required
            value={form.service}
            onChange={handleChange}
            className="w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors"
          >
            <option value="">Selecione o serviço</option>
            {SERVICES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>

        {fields && fields.platforms.length > 0 && (
          <div>
            <label className="block text-xs font-semibold text-foreground/70 mb-1.5">
              {fields.platformLabel}
            </label>
            <select
              name="platform"
              value={form.platform}
              onChange={handleChange}
              className="w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors"
            >
              <option value="">{fields.platformPlaceholder}</option>
              {fields.platforms.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </div>
        )}

        {fields && (fields.showVolume || fields.showHosts) && (
          <div className={`grid gap-4 ${fields.showVolume && fields.showHosts ? "sm:grid-cols-2" : ""}`}>
            {fields.showVolume && (
              <div>
                <label className="block text-xs font-semibold text-foreground/70 mb-1.5">
                  {fields.volumeLabel}
                </label>
                <select
                  name="dataRange"
                  value={form.dataRange}
                  onChange={handleChange}
                  className="w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors"
                >
                  <option value="">Selecione o volume</option>
                  {DATA_RANGES.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </div>
            )}
            {fields.showHosts && (
              <div>
                <label className="block text-xs font-semibold text-foreground/70 mb-1.5">
                  {fields.hostsLabel}
                </label>
                <input
                  type="number"
                  name="hosts"
                  min="1"
                  value={form.hosts}
                  onChange={handleChange}
                  className="w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors"
                  placeholder={fields.hostsPlaceholder}
                />
              </div>
            )}
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-foreground/70 mb-1.5">
            Detalhes adicionais
          </label>
          <textarea
            name="details"
            value={form.details}
            onChange={handleChange}
            rows={3}
            className="w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors resize-none"
            placeholder={fields?.detailsPlaceholder || "Conte-nos sobre sua infraestrutura, requisitos especiais, retenção desejada, etc."}
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="liquid-fill relative w-full inline-flex items-center justify-center gap-2 px-6 py-3 rounded-md bg-primary text-white font-semibold hover:bg-primary/90 transition-colors disabled:opacity-60 orange-pulse"
        >
          {loading ? (
            "Enviando..."
          ) : (
            <>
              <MessageCircle className="w-4 h-4" />
              Enviar Solicitação de Orçamento
            </>
          )}
        </button>

        <p className="text-center text-xs text-foreground/40">
          Seus dados estão protegidos. Não compartilhamos suas informações.
        </p>
      </form>
    </div>
  );
}