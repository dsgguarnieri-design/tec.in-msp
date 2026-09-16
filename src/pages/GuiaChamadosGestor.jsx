import React from "react";
import usePageMeta from "@/hooks/usePageMeta";
import {
  Accessibility, Activity, Archive, Bell, BookOpenCheck, Building2,
  CalendarClock, CheckCircle, Download, Eye, FileBarChart, FileText,
  Filter, KeyRound, Leaf, LifeBuoy, LockKeyhole, MessageCircle, Monitor,
  Search, Settings, ShieldCheck, Smartphone, TicketCheck, Users,
} from "lucide-react";

const Step = ({ number, children, icon: Icon }) => (
  <div className="flex gap-3 mb-3">
    <div className="flex flex-col items-center shrink-0">
      <div className="w-7 h-7 rounded-full bg-blue-600 text-white text-xs font-bold flex items-center justify-center">{number}</div>
      <div className="w-px flex-1 bg-border mt-1" />
    </div>
    <div className="flex items-start gap-2 pb-1">
      {Icon && <Icon className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />}
      <p className="text-sm text-foreground/80 leading-relaxed">{children}</p>
    </div>
  </div>
);

const Notice = ({ children, warning = false }) => (
  <div className={`flex gap-2 items-start rounded-lg border px-3 py-2 mb-4 print:break-inside-avoid ${warning ? "border-amber-200 bg-amber-50 text-amber-800" : "border-blue-200 bg-blue-50 text-foreground/70"}`}>
    <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-blue-600" />
    <p className="text-xs leading-relaxed">{children}</p>
  </div>
);

const Section = ({ icon: Icon, title, children }) => (
  <section className="mb-7 print:break-inside-avoid">
    <div className="flex items-center gap-2 mb-3">
      <div className="w-8 h-8 rounded-lg bg-blue-100 flex items-center justify-center"><Icon className="w-4 h-4 text-blue-700" /></div>
      <h2 className="text-base font-heading font-bold text-foreground">{title}</h2>
    </div>
    {children}
  </section>
);

const Resource = ({ icon: Icon, title, label, children }) => (
  <div className="rounded-lg border border-border bg-secondary/20 p-4 print:break-inside-avoid">
    <div className="flex items-center justify-between gap-2">
      <Icon className="w-4 h-4 text-blue-600" />
      <span className={`rounded-full px-2 py-0.5 text-[9px] font-bold ${label === "PADRÃO" ? "bg-emerald-100 text-emerald-700" : "bg-blue-100 text-blue-700"}`}>{label}</span>
    </div>
    <h3 className="mt-2 text-sm font-bold text-foreground">{title}</h3>
    <p className="mt-1 text-xs leading-relaxed text-foreground/60">{children}</p>
  </div>
);

export default function GuiaChamadosGestor() {
  usePageMeta({
    title: "Guia de Chamados de Suporte para Gestores | TEC.IN MSP",
    description: "Guia completo para gestores gerenciarem chamados, técnicos e relatórios no painel Sentix AI da TEC.IN MSP.",
  });
  return (
    <div className="min-h-screen bg-secondary/30">
      <header className="bg-foreground text-white print:bg-white print:text-foreground print:border-b-2 print:border-blue-600">
        <div className="max-w-5xl mx-auto px-6 py-8 print:py-6">
          <div className="flex items-center justify-between flex-wrap gap-4">
            <div>
              <div className="font-mono-tech text-xs text-blue-400 tracking-widest mb-1 print:text-blue-600">// GUIA DA PLATAFORMA</div>
              <h1 className="text-2xl font-heading font-bold print:text-foreground">SENTIX AI — Guia do Gestor</h1>
              <p className="text-sm text-white/60 mt-1 print:text-foreground/60">Visão da empresa, chamados, patrimônio, TI Verde e módulos autorizados</p>
            </div>
            <button onClick={() => window.print()} className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-blue-600 text-white font-semibold text-sm hover:bg-blue-700 transition-colors print:hidden">
              <Download className="w-4 h-4" /> Baixar PDF
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-6 py-8 print:py-4">
        <div className="bg-white rounded-xl border border-border p-5 mb-8 print:break-inside-avoid">
          <div className="flex gap-3 items-start">
            <Building2 className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-sm font-bold text-foreground">Responsabilidade do gestor</h2>
              <p className="mt-1 text-sm leading-relaxed text-foreground/70">
                O gestor acompanha as empresas que foram vinculadas à sua conta. Ele pode visualizar os chamados dos usuários dessas empresas e usar os módulos liberados, mas <strong>não é o administrador global do SENTIX</strong> e não acessa dados de outros clientes.
              </p>
            </div>
          </div>
        </div>

        <Section icon={LockKeyhole} title="1. Escopo de empresa e permissões">
          <Step number="1" icon={Building2}>No painel inicial, selecione uma empresa autorizada para entrar no contexto correto.</Step>
          <Step number="2" icon={Eye}>Chamados, notificações, patrimônio, credenciais e indicadores são filtrados pelas empresas vinculadas à sua conta.</Step>
          <Step number="3" icon={Settings}>Patrimônio e TI Verde são recursos padrão do gestor. Ativos, monitoramento, segurança, backup e outros módulos podem depender de autorização adicional.</Step>
          <Notice warning>Se sua conta exibir dados de uma empresa que não deveria estar vinculada, interrompa o uso e informe imediatamente a TEC.IN.</Notice>
        </Section>

        <Section icon={Activity} title="2. Painel, indicadores e notificações">
          <Step number="1" icon={Activity}>Use o painel para acompanhar os indicadores disponibilizados para suas empresas e acessar rapidamente os módulos liberados.</Step>
          <Step number="2" icon={Bell}>O sininho reúne mensagens e alterações relacionadas às empresas sob sua responsabilidade; avisos de outros clientes não devem aparecer.</Step>
          <Step number="3" icon={Filter}>Nos módulos que possuem filtros, selecione empresa, período, tipo ou status antes de analisar e exportar informações.</Step>
          <Notice>Alguns alertas técnicos automáticos são encaminhados somente ao administrador da TEC.IN. O gestor continua acompanhando os chamados da própria empresa pela fila quando eles estiverem disponíveis.</Notice>
        </Section>

        <Section icon={TicketCheck} title="3. Gestão de chamados da empresa">
          <Step number="1" icon={Users}>O gestor visualiza os chamados de todos os usuários das empresas autorizadas, além dos próprios tickets.</Step>
          <Step number="2" icon={Search}>Pesquise por número, assunto, categoria, solicitante ou técnico e combine a busca com status, usuário e período.</Step>
          <Step number="3" icon={LifeBuoy}>Abra o chamado para acompanhar mensagens, anexos, responsável, atendimento remoto ou local, checklist e histórico de alterações.</Step>
          <Step number="4" icon={FileBarChart}>Use PDF ou CSV para relatórios de acompanhamento. A exportação respeita os filtros e seleções aplicados.</Step>
          <Step number="5" icon={CheckCircle}>A avaliação ao encerrar um chamado é opcional. Chamados de serviço concluído podem gerar lembretes ao solicitante até o fechamento.</Step>
          <Notice>Chamados criados automaticamente por regras técnicas não entram no SLA convencional de atendimento.</Notice>
        </Section>

        <Section icon={Archive} title="4. Patrimônio — recurso padrão do gestor">
          <Step number="1" icon={Archive}>Cadastre ou consulte bens físicos, responsáveis, localização, valor, categoria, status, garantia e documentos.</Step>
          <Step number="2" icon={FileText}>Use etiquetas e QR Code para identificação e mantenha anexos, notas e comprovantes junto ao registro.</Step>
          <Step number="3" icon={Activity}>Registre manutenções, movimentações, reaproveitamento e mudanças no ciclo de vida do bem.</Step>
          <Step number="4" icon={FileBarChart}>Aplique filtros e gere relatórios conforme as permissões de edição ou visualização concedidas.</Step>
        </Section>

        <Section icon={Leaf} title="5. TI Verde — recurso padrão do gestor">
          <Step number="1" icon={Leaf}>Acesse a visão de sustentabilidade para acompanhar indicadores das empresas sob sua responsabilidade.</Step>
          <Step number="2" icon={Filter}>Filtre por empresa, tipo de ativo, categoria, status e pesquisa para localizar oportunidades de manutenção ou reaproveitamento.</Step>
          <Step number="3" icon={Archive}>Registre ações de manutenção, extensão de vida útil, reutilização, doação ou descarte com evidências quando aplicável.</Step>
          <Notice>Os indicadores apoiam decisões de TI mais responsáveis, mas não representam automaticamente certificação ambiental ou cálculo oficial de emissões.</Notice>
        </Section>

        <Section icon={KeyRound} title="6. Cofre e documentos">
          <Step number="1" icon={KeyRound}>O cofre organiza credenciais por usuário e empresa. O gestor visualiza apenas itens compartilhados com sua conta ou com as empresas autorizadas.</Step>
          <Step number="2" icon={LockKeyhole}>A senha de descriptografia é diferente da senha de login. Use a opção de alteração sempre que necessário e não compartilhe essa senha.</Step>
          <Step number="3" icon={Eye}>Visualizações relevantes ficam registradas para rastreabilidade.</Step>
          <Step number="4" icon={FileText}>Documentos corporativos seguem o mesmo princípio de separação por empresa e permissão.</Step>
        </Section>

        <Section icon={Monitor} title="7. Módulos adicionais quando autorizados">
          <div className="grid gap-3 sm:grid-cols-2">
            <Resource icon={Monitor} title="Ativos" label="OPCIONAL">Inventário, equipamentos vinculados, status, garantias e informações técnicas da empresa.</Resource>
            <Resource icon={Activity} title="Monitoramento" label="OPCIONAL">Sessões, indicadores, aplicações, capturas e alertas conforme política e autorização da empresa.</Resource>
            <Resource icon={ShieldCheck} title="Segurança" label="OPCIONAL">Proteção dos endpoints, riscos, incidentes e demais informações de segurança disponibilizadas.</Resource>
            <Resource icon={FileBarChart} title="Backup" label="OPCIONAL">Rotinas, histórico, integridade, restauração e evidências operacionais das soluções conectadas.</Resource>
            <Resource icon={CalendarClock} title="Agenda" label="OPCIONAL">Quadros, cartões e calendário integrado; a administração e sincronização de contas são normalmente reservadas ao administrador.</Resource>
            <Resource icon={MessageCircle} title="WhatsApp IA" label="PADRÃO">Abertura e consulta de chamados por conversa, seguindo a identificação e o escopo do usuário.</Resource>
          </div>
        </Section>

        <Section icon={MessageCircle} title="8. Orientação da equipe e WhatsApp">
          <Step number="1" icon={MessageCircle}>Apresente à equipe o botão <strong>“Agente de IA”</strong> para abrir ou consultar chamados pelo WhatsApp.</Step>
          <Step number="2" icon={Users}>Oriente cada colaborador a usar a própria conta. Isso mantém a autoria, as notificações e a privacidade corretas.</Step>
          <Step number="3" icon={FileText}>Compartilhe também o Guia do Usuário para explicar abertura, anexos, conclusão e reabertura de chamados.</Step>
        </Section>

        <Section icon={Accessibility} title="9. Acessibilidade, celular e ajuda interativa">
          <Step number="1" icon={Accessibility}>Use alto contraste, redução de movimentos e tamanho do texto entre 100% e 200%. As preferências são salvas no navegador.</Step>
          <Step number="2" icon={BookOpenCheck}>O botão de ajuda inicia tutoriais por perfil e percorre os menus e ações disponíveis para a conta.</Step>
          <Step number="3" icon={Smartphone}>A navegação mobile reúne os recursos essenciais autorizados para acompanhamento fora do computador.</Step>
          <Step number="4" icon={Settings}>Tema, feedback e alteração de senha ficam no menu do usuário.</Step>
        </Section>

        <div className="rounded-xl border border-blue-200 bg-blue-50 p-5 text-center print:break-inside-avoid">
          <BookOpenCheck className="mx-auto w-6 h-6 text-blue-600" />
          <h2 className="mt-2 font-heading font-bold text-foreground">Use o guia junto com o tutorial do painel</h2>
          <p className="mt-1 text-sm text-foreground/60">O guia explica regras e responsabilidades; o tutorial mostra, na tela, onde encontrar cada função liberada.</p>
        </div>

        <footer className="text-center py-6 print:py-3">
          <p className="text-xs text-foreground/40">TEC.IN MSP · SENTIX AI · Guia do Gestor</p>
          <p className="text-xs text-foreground/40 mt-1">Atualizado em agosto de 2026 · Recursos disponíveis conforme perfil, empresa e contrato.</p>
        </footer>
      </main>
    </div>
  );
}