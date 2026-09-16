import React from "react";
import usePageMeta from "@/hooks/usePageMeta";
import {
  Accessibility, Bell, BookOpenCheck, CheckCircle, Download, Eye, FileText,
  KeyRound, LifeBuoy, LockKeyhole, LogIn, MessageCircle, Monitor, Paperclip,
  RotateCcw, Search, Send, Settings, ShieldCheck, Smartphone, Star,
  TicketCheck, UserRound,
} from "lucide-react";

const Step = ({ number, children, icon: Icon }) => (
  <div className="flex gap-3 mb-3">
    <div className="flex flex-col items-center shrink-0">
      <div className="w-7 h-7 rounded-full bg-primary text-white text-xs font-bold flex items-center justify-center">{number}</div>
      <div className="w-px flex-1 bg-border mt-1" />
    </div>
    <div className="flex items-start gap-2 pb-1">
      {Icon && <Icon className="w-4 h-4 text-primary shrink-0 mt-0.5" />}
      <p className="text-sm text-foreground/80 leading-relaxed">{children}</p>
    </div>
  </div>
);

const Notice = ({ children, tone = "primary" }) => {
  const colors = tone === "warning"
    ? "bg-amber-50 border-amber-200 text-amber-800"
    : "bg-primary/5 border-primary/20 text-foreground/70";
  return (
    <div className={`flex gap-2 items-start border rounded-lg px-3 py-2 mb-4 print:break-inside-avoid ${colors}`}>
      <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-primary" />
      <p className="text-xs leading-relaxed">{children}</p>
    </div>
  );
};

const Section = ({ icon: Icon, title, children }) => (
  <section className="mb-7 print:break-inside-avoid">
    <div className="flex items-center gap-2 mb-3">
      <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center"><Icon className="w-4 h-4 text-primary" /></div>
      <h2 className="text-base font-heading font-bold text-foreground">{title}</h2>
    </div>
    {children}
  </section>
);

const Resource = ({ icon: Icon, title, children }) => (
  <div className="rounded-lg border border-border bg-secondary/20 p-4 print:break-inside-avoid">
    <Icon className="w-4 h-4 text-primary" />
    <h3 className="mt-2 text-sm font-bold text-foreground">{title}</h3>
    <p className="mt-1 text-xs leading-relaxed text-foreground/60">{children}</p>
  </div>
);

export default function GuiaChamadosUsuario() {
  usePageMeta({
    title: "Guia de Chamados de Suporte para Usuários | TEC.IN MSP",
    description: "Aprenda a abrir, acompanhar e avaliar chamados de suporte de TI no painel Sentix AI da TEC.IN MSP.",
  });
  return (
    <div className="min-h-screen bg-secondary/30">
      <header className="bg-foreground text-white print:bg-white print:text-foreground print:border-b-2 print:border-primary">
        <div className="max-w-5xl mx-auto px-6 py-8 print:py-6">
          <div className="flex items-center justify-between flex-wrap gap-4">
            <div>
              <div className="font-mono-tech text-xs text-primary tracking-widest mb-1 print:text-primary">// GUIA DA PLATAFORMA</div>
              <h1 className="text-2xl font-heading font-bold print:text-foreground">SENTIX AI — Guia do Usuário</h1>
              <p className="text-sm text-white/60 mt-1 print:text-foreground/60">Acesso, suporte, notificações, cofre e recursos autorizados</p>
            </div>
            <button onClick={() => window.print()} className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-primary text-white font-semibold text-sm hover:bg-primary/90 transition-colors print:hidden">
              <Download className="w-4 h-4" /> Baixar PDF
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-6 py-8 print:py-4">
        <div className="bg-white rounded-xl border border-border p-5 mb-8 print:break-inside-avoid">
          <div className="flex items-start gap-3">
            <UserRound className="w-5 h-5 text-primary shrink-0 mt-0.5" />
            <div>
              <h2 className="text-sm font-bold text-foreground">O que o perfil de usuário pode fazer</h2>
              <p className="mt-1 text-sm leading-relaxed text-foreground/70">
                O usuário comum acompanha <strong>somente os próprios chamados</strong> e recebe notificações destinadas a ele. Cofre, documentos, ativos vinculados e outros módulos aparecem conforme as permissões liberadas pela empresa.
              </p>
            </div>
          </div>
        </div>

        <Section icon={LogIn} title="1. Primeiro acesso e navegação">
          <Step number="1" icon={LogIn}>Abra o convite enviado pela TEC.IN, conclua o cadastro e defina sua senha pessoal.</Step>
          <Step number="2" icon={Monitor}>Acesse <strong>tecinmsp.com.br/login</strong>. No painel, entre na empresa disponível para abrir o ambiente de trabalho.</Step>
          <Step number="3" icon={RotateCcw}>Se esquecer a senha de login, use <strong>“Esqueci minha senha”</strong>. Essa senha é diferente da senha de descriptografia do cofre.</Step>
          <Notice>Os menus exibidos no computador e no celular respeitam seu perfil. Se um recurso citado neste guia não estiver visível, ele pode não ter sido habilitado para sua conta.</Notice>
        </Section>

        <Section icon={LockKeyhole} title="2. Privacidade e limites do seu acesso">
          <Step number="1" icon={Eye}>Na área de chamados, você visualiza os tickets abertos com a sua conta — não os chamados de outros colegas.</Step>
          <Step number="2" icon={Bell}>O sininho mostra somente avisos relacionados a você e aos recursos que sua conta pode acessar.</Step>
          <Step number="3" icon={ShieldCheck}>Dados de outras empresas, credenciais não compartilhadas e ativos sem vínculo permanecem fora da sua visualização.</Step>
          <Notice tone="warning">Nunca compartilhe sua senha de acesso ou a senha do cofre. Se aparecer informação de outro usuário ou de outra empresa, avise a TEC.IN pelo Feedback do Sistema.</Notice>
        </Section>

        <Section icon={LifeBuoy} title="3. Abrir um chamado de suporte">
          <Step number="1" icon={TicketCheck}>Acesse <strong>Chamados</strong> dentro da empresa e clique em <strong>“Novo Chamado”</strong>.</Step>
          <Step number="2" icon={FileText}>Escolha categoria e prioridade, informe um assunto objetivo e descreva quando o problema começou, quem foi afetado e o que já tentou fazer.</Step>
          <Step number="3" icon={Monitor}>Quando o problema estiver em um equipamento listado, selecione a máquina. Isso envia ao suporte o contexto técnico correto.</Step>
          <Step number="4" icon={Paperclip}>Anexe fotos, vídeos, capturas de tela ou documentos que ajudem no diagnóstico e finalize em <strong>“Abrir Chamado”</strong>.</Step>
          <Notice>Use prioridade crítica somente quando houver indisponibilidade grave ou risco imediato para a operação.</Notice>
        </Section>

        <Section icon={Search} title="4. Acompanhar, responder e concluir">
          <Step number="1" icon={Search}>Use a pesquisa e as abas de chamados abertos ou resolvidos para encontrar seu ticket.</Step>
          <Step number="2" icon={Bell}>Mensagens novas aparecem no chamado e no centro de notificações. Ao abrir o ticket, a leitura é registrada.</Step>
          <Step number="3" icon={Send}>Digite a resposta na conversa. O clipe permite enviar novos anexos durante o atendimento.</Step>
          <Step number="4" icon={CheckCircle}>Quando o serviço estiver concluído, você pode resolver ou fechar o chamado. A avaliação de 1 a 5 estrelas é <strong>opcional</strong>.</Step>
          <Step number="5" icon={RotateCcw}>Se o problema retornar, abra o ticket resolvido e use <strong>“Reabrir Chamado”</strong>.</Step>
          <Notice>Se o técnico marcar “Serviço Concluído” e o chamado continuar aberto, o SENTIX pode enviar lembretes para você finalizar o atendimento.</Notice>
        </Section>

        <Section icon={MessageCircle} title="5. Agente de IA pelo WhatsApp">
          <Step number="1" icon={MessageCircle}>Na área de chamados, use o botão <strong>“Agente de IA”</strong> para abrir a conversa oficial no WhatsApp.</Step>
          <Step number="2" icon={LifeBuoy}>Escreva naturalmente o que aconteceu. O assistente identifica sua conta e orienta a abertura do chamado.</Step>
          <Step number="3" icon={Paperclip}>Quando disponível, envie imagens ou documentos e consulte o andamento dos seus tickets pelo próprio WhatsApp.</Step>
          <Notice>O WhatsApp é um canal adicional. Informações completas e anexos objetivos ajudam a equipe técnica a atender mais rápido.</Notice>
        </Section>

        <Section icon={KeyRound} title="6. Meu Cofre e documentos">
          <Step number="1" icon={KeyRound}>Em <strong>Meu Cofre</strong>, crie uma senha de descriptografia diferente da senha de login. Ela protege a leitura das credenciais.</Step>
          <Step number="2" icon={Eye}>Você verá somente credenciais pessoais ou compartilhadas explicitamente com sua conta.</Step>
          <Step number="3" icon={Settings}>Use a opção de alteração da senha do cofre quando necessário. A troca deve preservar o acesso aos registros existentes.</Step>
          <Step number="4" icon={FileText}>Na área de documentos, consulte apenas arquivos disponibilizados para sua empresa ou para seu perfil.</Step>
        </Section>

        <Section icon={Monitor} title="7. Ativos e outros recursos autorizados">
          <div className="grid gap-3 sm:grid-cols-2">
            <Resource icon={Monitor} title="Ativos vinculados">Quando habilitado, consulte informações dos equipamentos associados à sua conta e selecione o ativo correto ao abrir um chamado.</Resource>
            <Resource icon={KeyRound} title="Cofre autorizado">Credenciais continuam separadas por usuário e empresa, com registro das visualizações relevantes.</Resource>
            <Resource icon={FileText} title="Documentos">Materiais, orientações e arquivos corporativos aparecem conforme o compartilhamento definido.</Resource>
            <Resource icon={Bell} title="Notificações">Avisos de mensagens, alterações e pendências ficam concentrados no sininho do painel.</Resource>
          </div>
        </Section>

        <Section icon={Accessibility} title="8. Preferências, acessibilidade e ajuda">
          <Step number="1" icon={Settings}>No menu do avatar, altere senha, tema do painel, feedback e outras preferências disponíveis.</Step>
          <Step number="2" icon={Accessibility}>No botão de acessibilidade, ative alto contraste, reduza movimentos ou ajuste o texto entre 100% e 200%. As preferências ficam salvas no navegador.</Step>
          <Step number="3" icon={BookOpenCheck}>Clique em <strong>Ajuda</strong> para iniciar tutoriais que mostram menus e botões passo a passo de acordo com seu perfil.</Step>
          <Step number="4" icon={Smartphone}>No celular, use a navegação mobile para acessar chamados, notificações e demais módulos permitidos.</Step>
          <Step number="5" icon={Star}>Use <strong>Feedback do Sistema</strong> para relatar falhas ou sugerir melhorias diretamente à TEC.IN.</Step>
        </Section>

        <div className="rounded-xl border border-primary/20 bg-primary/5 p-5 text-center print:break-inside-avoid">
          <BookOpenCheck className="mx-auto w-6 h-6 text-primary" />
          <h2 className="mt-2 font-heading font-bold text-foreground">Precisa rever alguma função?</h2>
          <p className="mt-1 text-sm text-foreground/60">Abra a ajuda no painel para executar o tutorial interativo ou fale com a TEC.IN pelo canal oficial de suporte.</p>
        </div>

        <footer className="text-center py-6 print:py-3">
          <p className="text-xs text-foreground/40">TEC.IN MSP · SENTIX AI · Guia do Usuário</p>
          <p className="text-xs text-foreground/40 mt-1">Atualizado em agosto de 2026 · Recursos disponíveis conforme perfil e contrato.</p>
        </footer>
      </main>
    </div>
  );
}