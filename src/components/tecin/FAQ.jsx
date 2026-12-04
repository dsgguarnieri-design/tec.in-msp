import React, { useState } from "react";
import { ChevronDown } from "lucide-react";

const FAQS = [
  { q: "O backup pode ser protegido contra ransomware?", a: "Sim. Conforme o provedor e a política contratada, configuramos recursos como Object Lock / WORM, segregação de credenciais e cópia secundária. A imutabilidade depende da configuração do destino e deve ser validada no projeto." },
  { q: "Quanto tempo leva para recuperar meus dados?", a: "O RTO depende do volume, da conexão, do tipo de sistema e da modalidade de restauração. O objetivo é definido após diagnóstico e registrado na proposta; recuperações granulares tendem a ser mais rápidas que uma restauração completa." },
  { q: "Quais plataformas são suportadas?", a: "Suportamos 12+ plataformas: Windows Server, Linux, macOS, Hyper-V, VMware, Proxmox VE, Microsoft 365, Google Workspace, SQL Server, PostgreSQL, MySQL e MariaDB." },
  { q: "Como funciona o contrato e o prazo de fidelidade?", a: "Trabalhamos com contratos flexíveis mensais ou anuais. Não cobramos taxa de setup e você pode ajustar o volume de dados a qualquer momento conforme sua necessidade." },
  { q: "Por quanto tempo meus backups são mantidos?", a: "O período de retenção é configurável conforme sua política — dias, semanas, meses ou anos. Recomendamos no mínimo 30 dias com retenção GFS (Grandfather-Father-Son) para conformidade." },
  { q: "Vocês oferecem monitoramento 24/7?", a: "Sim. Monitoramos todos os backups em tempo real, 24 horas por dia, 7 dias por semana. Você recebe relatórios automatizados e alertas proativos caso algum backup apresente falha." },
  { q: "O serviço apoia requisitos da LGPD?", a: "O serviço é desenhado para apoiar controles de privacidade e segurança aplicáveis à LGPD. Certificações e frameworks como SOC 2, ISO 27001 ou HIPAA pertencem aos provedores e aos escopos contratados; não representam certificação automática da TEC.IN MSP nem do cliente." },
  { q: "Como faço para começar?", a: "Simples: solicite um diagnóstico gratuito. Avaliamos sua infraestrutura, desenhamos uma política de backup sob medida e enviamos uma proposta personalizada — sem custo e sem compromisso." },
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
            <div key={idx} className="bg-card rounded-xl border border-border overflow-hidden">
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