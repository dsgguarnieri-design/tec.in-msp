import React from "react";
import {
  Mail,
  Users,
  Share2,
  Sparkles,
  ShieldCheck,
  ArrowRight,
  CheckCircle2,
  CreditCard,
  RefreshCcw,
  Headset,
  Rocket,
} from "lucide-react";

const PLANS = [
  {
    title: "Business Basic",
    desc: "E-mail corporativo Exchange, Teams, SharePoint e Office na web.",
    features: ["E-mail com domínio próprio", "Microsoft Teams para reuniões", "1 TB de OneDrive por usuário"],
  },
  {
    title: "Business Standard",
    desc: "Tudo do Basic + aplicativos de desktop Word, Excel, PowerPoint e Outlook.",
    features: ["Apps de desktop completos", "Webinars e transmissões no Teams", "Apps para celular e tablet"],
  },
  {
    title: "Business Premium",
    desc: "Tudo do Standard + segurança avançada e gestão de dispositivos com Intune.",
    features: ["Microsoft Intune", "Entra ID Protection", "Backup de dados do M365 incluso"],
  },
  {
    title: "Enterprise (E3/E5)",
    desc: "Para operações maiores: conformidade, análise de dados e segurança ampliadas.",
    features: ["Conformidade avançada", "Microsoft Copilot opcional", "Escopo sob medida"],
  },
];

const WORKLOADS = [
  { icon: Mail, label: "Exchange Online", desc: "E-mail corporativo com domínio próprio, calendários e proteção antispam" },
  { icon: Users, label: "Microsoft Teams", desc: "Chat, reuniões e colaboração da equipe em um só lugar" },
  { icon: Share2, label: "SharePoint & OneDrive", desc: "Documentos compartilhados, versionamento e 1 TB por usuário" },
  { icon: Sparkles, label: "Copilot", desc: "IA integrada aos aplicativos para acelerar o trabalho diário" },
  { icon: ShieldCheck, label: "Intune & Defender", desc: "Gestão de dispositivos e proteção das contas da empresa" },
];

const PARTNER_ROLE = [
  { icon: CreditCard, title: "Compra e ativação", desc: "Licenças adquiridas diretamente pela TEC.IN como parceira CSP — sem burocracia para sua empresa." },
  { icon: RefreshCcw, title: "Gestão e renovação", desc: "Acompanhamos vencimentos, adicionamos e removemos licenças conforme sua equipe muda." },
  { icon: Headset, title: "Suporte de faturamento", desc: "Cobrança mensal em reais, nota fiscal e um único ponto de contato para dúvidas." },
  { icon: Rocket, title: "Implantação completa", desc: "Configuramos o tenant, migramos e-mails e treinamos sua equipe para começar a usar no dia 1." },
];

const scrollToQuote = () => {
  window.dispatchEvent(
    new CustomEvent("tecin:quote-context", {
      detail: { service: "Cloud Computing", platform: "Licenciamento Microsoft 365 (CSP)" },
    })
  );
};

export default function Microsoft365Tab() {
  return (
    <div>
      {/* Plans */}
      <section className="relative py-20 overflow-hidden bg-secondary/30">
        <div className="absolute inset-0 grid-bg-light opacity-40" />
        <div className="relative z-10 max-w-7xl mx-auto px-6">
          <div className="text-center max-w-2xl mx-auto mb-16">
            <div className="font-mono-tech text-xs text-primary tracking-widest mb-4">
              // PLANOS MICROSOFT 365
            </div>
            <h2 className="text-4xl sm:text-5xl font-heading font-bold tracking-tight text-foreground">
              A licença certa, <span className="text-primary">sem pagar a mais</span>.
            </h2>
            <p className="mt-4 text-lg text-foreground/60">
              Analisamos como sua equipe trabalha e indicamos o plano que entrega exatamente
              o que você precisa — nada de licenças ociosas encarecendo a mensalidade.
            </p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            {PLANS.map((plan) => (
              <div
                key={plan.title}
                className="group bg-white rounded-xl border border-border p-7 hover:border-primary/30 hover:shadow-lg transition-all duration-300 flex flex-col"
              >
                <h3 className="text-lg font-heading font-bold mb-3 text-foreground">{plan.title}</h3>
                <p className="text-sm text-foreground/60 leading-relaxed mb-5 flex-1">{plan.desc}</p>
                <div className="space-y-2 pt-4 border-t border-border">
                  {plan.features.map((feature) => (
                    <div key={feature} className="flex items-center gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-primary shrink-0" />
                      <span className="text-xs text-foreground/60">{feature}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Workloads */}
      <section className="relative py-20 overflow-hidden">
        <div className="absolute inset-0 grid-bg-light opacity-40" />
        <div className="relative z-10 max-w-7xl mx-auto px-6">
          <div className="bg-white rounded-xl border border-border p-8 shadow-sm">
            <div className="flex items-center gap-3 mb-6">
              <div className="w-1 h-6 bg-primary rounded-full" />
              <h3 className="text-lg font-heading font-semibold text-foreground">
                O que sua empresa ganha no dia a dia
              </h3>
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-4">
              {WORKLOADS.map((item) => (
                <div
                  key={item.label}
                  className="group rounded-lg border border-border bg-secondary/30 p-5 hover:border-primary/30 transition-colors text-center"
                >
                  <item.icon className="w-6 h-6 text-primary mx-auto mb-3" />
                  <div className="text-sm font-semibold text-foreground mb-1">{item.label}</div>
                  <div className="text-xs text-foreground/50">{item.desc}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Partner role */}
      <section className="relative py-20 overflow-hidden bg-secondary/30">
        <div className="absolute inset-0 grid-bg-light opacity-40" />
        <div className="relative z-10 max-w-7xl mx-auto px-6">
          <div className="text-center max-w-2xl mx-auto mb-16">
            <div className="font-mono-tech text-xs text-primary tracking-widest mb-4">
              // REVENDA CSP · POR QUE COMPRAR CONOSCO
            </div>
            <h2 className="text-4xl sm:text-5xl font-heading font-bold tracking-tight text-foreground">
              Sua empresa compra da Microsoft, <span className="text-primary">com um especialista do lado</span>.
            </h2>
            <p className="mt-4 text-lg text-foreground/60">
              Como parceiro revendedor no programa CSP da Microsoft, intermediamos suas
              licenças — e assumimos a gestão completa depois da venda.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {PARTNER_ROLE.map((item) => (
              <div key={item.title} className="bg-white rounded-xl border border-border p-6 hover:border-primary/30 hover:shadow-md transition-all">
                <div className="w-12 h-12 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center mb-5">
                  <item.icon className="w-6 h-6 text-primary" />
                </div>
                <h3 className="text-lg font-heading font-bold mb-2 text-foreground">{item.title}</h3>
                <p className="text-sm text-foreground/60 leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="relative py-20 overflow-hidden bg-foreground text-white">
        <div
          className="absolute inset-0 opacity-5"
          style={{
            backgroundImage: `linear-gradient(hsla(0,0%,100%,0.08) 1px, transparent 1px), linear-gradient(90deg, hsla(0,0%,100%,0.08) 1px, transparent 1px)`,
            backgroundSize: "32px 32px",
          }}
        />
        <div className="relative z-10 max-w-4xl mx-auto px-6 text-center">
          <h2 className="text-3xl sm:text-4xl font-heading font-bold mb-4">
            Pronto para licenciar seu Microsoft 365?
          </h2>
          <p className="text-white/60 mb-8 max-w-xl mx-auto">
            Levantamos a necessidade da sua equipe e montamos a proposta de licenciamento
            ideal — sem custo, sem compromisso.
          </p>
          <a
            href="#contato"
            onClick={scrollToQuote}
            className="liquid-fill relative inline-flex items-center gap-2 px-7 py-3.5 rounded-md bg-primary text-white font-semibold hover:bg-primary/90 transition-colors orange-pulse"
          >
            Solicitar Diagnóstico Gratuito
            <ArrowRight className="w-4 h-4" />
          </a>
        </div>
      </section>
    </div>
  );
}