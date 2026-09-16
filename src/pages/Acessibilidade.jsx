import { Accessibility, CheckCircle2, Keyboard, Mail, Monitor, Volume2 } from "lucide-react";
import usePageMeta from "@/hooks/usePageMeta";
import Navbar from "@/components/tecin/Navbar";
import ComplianceFooter from "@/components/tecin/ComplianceFooter";
import FloatingWhatsApp from "@/components/tecin/FloatingWhatsApp";

const resources = [
  { icon: Keyboard, title: "Navegação por teclado", text: "Menus, formulários e ações principais podem ser operados sem mouse. Use Tab para avançar e Shift + Tab para voltar." },
  { icon: Monitor, title: "Leitores de tela", text: "A estrutura semântica, os nomes acessíveis e as mensagens de estado estão sendo aprimorados para tecnologias assistivas." },
  { icon: Accessibility, title: "Ajustes visuais", text: "O botão de acessibilidade permite aumentar o texto, ativar alto contraste e reduzir movimentos." },
  { icon: Volume2, title: "Conteúdo compreensível", text: "Buscamos textos objetivos, instruções claras, estados identificados por texto e não somente por cores." },
];

export default function Acessibilidade() {
  usePageMeta({
    title: "Acessibilidade Digital | TEC.IN MSP",
    description: "Compromisso da TEC.IN MSP com acessibilidade digital: navegação por teclado, leitores de tela, alto contraste e ajustes de fonte.",
  });
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <main id="main-content" tabIndex={-1} className="mx-auto max-w-6xl px-6 pb-20 pt-52 sm:pt-56">
        <div className="max-w-3xl">
          <p className="font-mono-tech text-xs uppercase tracking-[0.24em] text-primary">Acessibilidade digital</p>
          <h1 className="mt-4 font-heading text-4xl font-bold tracking-tight sm:text-5xl">Tecnologia deve funcionar para todas as pessoas.</h1>
          <p className="mt-6 text-lg leading-8 text-foreground/70">
            A TEC.IN MSP está evoluindo continuamente o site e o SENTIX AI para atender às Diretrizes de Acessibilidade para Conteúdo Web (WCAG) 2.2, nível AA.
          </p>
        </div>

        <section aria-labelledby="recursos-acessibilidade" className="mt-14">
          <h2 id="recursos-acessibilidade" className="text-2xl font-bold">Recursos disponíveis</h2>
          <div className="mt-6 grid gap-4 md:grid-cols-2">
            {resources.map(({ icon: Icon, title, text }) => (
              <article key={title} className="rounded-xl border border-border bg-card p-6">
                <Icon className="h-6 w-6 text-primary" aria-hidden="true" />
                <h3 className="mt-4 text-lg font-bold">{title}</h3>
                <p className="mt-2 leading-7 text-foreground/65">{text}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="mt-12 rounded-2xl border border-primary/20 bg-primary/5 p-7" aria-labelledby="compromisso-acessibilidade">
          <h2 id="compromisso-acessibilidade" className="text-2xl font-bold">Nosso compromisso</h2>
          <ul className="mt-5 space-y-3">
            {["Avaliar os fluxos públicos e autenticados com testes automáticos e manuais.", "Corrigir barreiras encontradas e evitar novas barreiras no desenvolvimento.", "Manter um canal direto para relatar dificuldades de acesso."].map((item) => (
              <li key={item} className="flex gap-3"><CheckCircle2 className="mt-1 h-5 w-5 shrink-0 text-primary" aria-hidden="true" /><span>{item}</span></li>
            ))}
          </ul>
        </section>

        <section className="mt-12" aria-labelledby="contato-acessibilidade">
          <h2 id="contato-acessibilidade" className="text-2xl font-bold">Encontrou uma barreira?</h2>
          <p className="mt-3 max-w-3xl leading-7 text-foreground/65">Informe a página, a ação que tentou realizar e a tecnologia assistiva utilizada. Vamos analisar o problema e retornar com uma orientação.</p>
          <a href="mailto:contato@tecinmsp.com.br?subject=Acessibilidade%20digital" className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-md bg-primary px-5 py-3 font-semibold text-primary-foreground hover:bg-primary/90">
            <Mail className="h-4 w-4" aria-hidden="true" />contato@tecinmsp.com.br
          </a>
          <p className="mt-8 text-sm text-foreground/50">Declaração publicada em agosto de 2026. Próxima revisão prevista após a auditoria WCAG 2.2 AA completa.</p>
        </section>
      </main>
      <ComplianceFooter />
      <FloatingWhatsApp />
    </div>
  );
}