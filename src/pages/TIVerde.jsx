import { BatteryCharging, Leaf, MonitorCog, Recycle, Route, ShieldCheck } from "lucide-react";
import usePageMeta from "@/hooks/usePageMeta";
import { Link } from "react-router-dom";
import Navbar from "@/components/tecin/Navbar";
import ComplianceFooter from "@/components/tecin/ComplianceFooter";
import FloatingWhatsApp from "@/components/tecin/FloatingWhatsApp";

const practices = [
  { icon: MonitorCog, title: "Vida útil dos ativos", text: "Inventário, manutenção, garantia e saúde do equipamento ajudam a reparar antes de substituir." },
  { icon: ShieldCheck, title: "Prevenção e automação", text: "Patches, alertas e monitoramento reduzem falhas, indisponibilidade e trocas prematuras." },
  { icon: Route, title: "Suporte remoto", text: "Diagnóstico e atendimento remoto podem reduzir deslocamentos quando a presença física não é necessária." },
  { icon: BatteryCharging, title: "Uso responsável de energia", text: "Políticas de energia e visibilidade de equipamentos ociosos apoiam decisões de consumo consciente." },
  { icon: Recycle, title: "Economia circular", text: "O patrimônio diferencia itens em uso, manutenção, estoque, doação e descarte para apoiar rastreabilidade." },
  { icon: Leaf, title: "Medição transparente", text: "Indicadores devem informar período, fonte e metodologia. Estimativas são apresentadas como estimativas." },
];

export default function TIVerde() {
  usePageMeta({
    title: "TI Verde e Sustentabilidade em TI | TEC.IN MSP",
    description: "Como sua empresa pode reduzir custos e impacto ambiental com TI: vida útil de ativos, descarte responsável e eficiência energética.",
  });
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <main id="main-content" tabIndex={-1} className="mx-auto max-w-7xl px-6 pb-20 pt-52 sm:pt-56">
        <section className="grid items-center gap-10 lg:grid-cols-[1.1fr_.9fr]">
          <div>
            <p className="font-mono-tech text-xs uppercase tracking-[0.24em] text-emerald-600">TI Verde com gestão prática</p>
            <h1 className="mt-4 font-heading text-4xl font-bold tracking-tight sm:text-6xl">Mais controle, mais vida útil, menos desperdício.</h1>
            <p className="mt-6 max-w-3xl text-lg leading-8 text-foreground/70">O Sentix AI, exclusivo da TEC.IN MSP, reúne informações técnicas, manutenção, segurança e patrimônio para apoiar decisões que prolonguem a vida dos equipamentos e reduzam desperdícios operacionais.</p>
            <Link to="/sentix-ia" className="mt-7 inline-flex min-h-11 items-center rounded-md bg-emerald-700 px-6 py-3 font-semibold text-white hover:bg-emerald-800">Conhecer o Sentix AI</Link>
          </div>
          <div className="rounded-3xl border border-emerald-500/20 bg-emerald-500/5 p-8">
            <Leaf className="h-12 w-12 text-emerald-600" aria-hidden="true" />
            <h2 className="mt-6 text-2xl font-bold">TI verde sem promessas vagas</h2>
            <p className="mt-4 leading-7 text-foreground/65">A sustentabilidade depende de dados confiáveis, metas e melhoria contínua. Por isso, evitamos transformar estimativas ambientais em resultados garantidos.</p>
          </div>
        </section>

        <section aria-labelledby="praticas-ti-verde" className="mt-20">
          <h2 id="praticas-ti-verde" className="text-3xl font-bold">Como o Sentix apoia a TI sustentável</h2>
          <div className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {practices.map(({ icon: Icon, title, text }) => (
              <article key={title} className="rounded-2xl border border-border bg-card p-6">
                <Icon className="h-7 w-7 text-emerald-600" aria-hidden="true" />
                <h3 className="mt-4 text-lg font-bold">{title}</h3>
                <p className="mt-2 leading-7 text-foreground/65">{text}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="mt-16 rounded-2xl border border-border bg-secondary/30 p-8" aria-labelledby="metas-ti-verde">
          <h2 id="metas-ti-verde" className="text-2xl font-bold">Indicadores em evolução</h2>
          <p className="mt-3 max-w-4xl leading-7 text-foreground/65">O roadmap inclui idade média dos ativos, manutenção versus substituição, equipamentos reparados e doados, descarte certificado, conformidade de patches, atendimentos remotos e políticas de energia por empresa.</p>
          <p className="mt-5 text-sm text-foreground/50">A TEC.IN MSP publicará metodologias e períodos de medição antes de divulgar indicadores ambientais quantitativos.</p>
        </section>
      </main>
      <ComplianceFooter />
      <FloatingWhatsApp />
    </div>
  );
}