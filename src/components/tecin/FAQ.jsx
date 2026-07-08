import React, { useState } from "react";
import { ChevronDown } from "lucide-react";

const FAQS = [
  { q: "O backup é realmente seguro contra ransomware?", a: "Sim. Usamos backups imutáveis (Object Lock / WORM) que não podem ser alterados ou excluídos, mesmo com acesso comprometido. Mesmo que um ataque de ransomware infecte sua rede, suas cópias permanecem intactas." },
  { q: "Quanto tempo leva para recuperar meus dados?", a: "Nosso RTO (Recovery Time Objective) médio é inferior a 1 hora para restauração completa. Para recuperação granular de arquivos individuais, a recuperação é praticamente instantânea via Instant Boot Restore." },
  { q: "Quais plataformas são suportadas?", a: "Suportamos 12+ plataformas: Windows Server, Linux, macOS, Hyper-V, VMware, Proxmox VE, Microsoft 365, Google Workspace, SQL Server, PostgreSQL, MySQL e MariaDB." },
  { q: "Como funciona o contrato e o prazo de fidelidade?", a: "Trabalhamos com contratos flexíveis mensais ou anuais. Não cobramos taxa de setup e você pode ajustar o volume de dados a qualquer momento conforme sua necessidade." },
  { q: "Por quanto tempo meus backups são mantidos?", a: "O período de retenção é configurável conforme sua política — dias, semanas, meses ou anos. Recomendamos no mínimo 30 dias com retenção GFS (Grandfather-Father-Son) para conformidade." },
  { q: "Vocês oferecem monitoramento 24/7?", a: "Sim. Monitoramos todos os backups em tempo real, 24 horas por dia, 7 dias por semana. Você recebe relatórios automatizados e alertas proativos caso algum backup apresente falha." },
  { q: "O serviço atende à LGPD?", a: "Sim. Toda nossa infraestrutura está em conformidade com a LGPD, além de SOC 2, ISO 27001 e HIPAA. Seus dados são criptografados com AES-256 em trânsito e em repouso." },
  { q: "Como faço para começar?", a: "Simples: solicite uma auditoria gratuita. Nossa equipe avalia sua infraestrutura, desenha uma política de backup sob medida e envia uma proposta personalizada — sem custo e sem compromisso." },
];

export default function FAQ() {
  const [open, setOpen] = useState(0);

  return (
    <section className="relative py-16 overflow-hidden bg-secondary/30">
      <div className="absolute inset-0 grid-bg-light opacity-40" />
      <div className="relative z-10 max-w-3xl mx-auto px-6">
        <div className="text-center mb-10">
          <div className="font-mono-tech text-xs text-primary tracking-widest mb-4">
            // PERGUNTAS FREQUENTES
          </div>
          <h2 className="text-4xl sm:text-5xl font-heading font-bold tracking-tight text-foreground">
            Tudo o que você <span className="text-primary">precisa saber</span>.
          </h2>
        </div>
        <div className="space-y-3">
          {FAQS.map((faq, idx) => (
            <div key={idx} className="bg-white rounded-xl border border-border overflow-hidden">
              <button
                onClick={() => setOpen(open === idx ? -1 : idx)}
                className="w-full flex items-center justify-between gap-4 p-5 text-left hover:bg-secondary/30 transition-colors"
              >
                <span className="text-sm font-semibold text-foreground">{faq.q}</span>
                <ChevronDown className={`w-5 h-5 text-primary shrink-0 transition-transform ${open === idx ? "rotate-180" : ""}`} />
              </button>
              {open === idx && (
                <div className="px-5 pb-5 text-sm text-foreground/60 leading-relaxed">
                  {faq.a}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}