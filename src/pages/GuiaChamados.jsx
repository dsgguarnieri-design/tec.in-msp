import React from "react";
import {
  Download, LifeBuoy, MessageCircle, Star, RotateCcw, Filter, FileText,
  CheckCircle, Monitor, Shield, Users, LogIn, ClipboardList, Send, Paperclip,
  Eye, FileDown, CheckSquare, Plus
} from "lucide-react";

const Step = ({ number, children, icon: Icon }) => (
  <div className="flex gap-3 mb-3">
    <div className="flex flex-col items-center shrink-0">
      <div className="w-7 h-7 rounded-full bg-primary text-white text-xs font-bold flex items-center justify-center">
        {number}
      </div>
      <div className="w-px flex-1 bg-border mt-1" />
    </div>
    <div className="flex items-start gap-2 pb-1">
      {Icon && <Icon className="w-4 h-4 text-primary shrink-0 mt-0.5" />}
      <p className="text-sm text-foreground/80 leading-relaxed">{children}</p>
    </div>
  </div>
);

const Tip = ({ children }) => (
  <div className="flex gap-2 items-start bg-primary/5 border border-primary/20 rounded-lg px-3 py-2 mb-4 print:break-inside-avoid">
    <span className="text-primary font-bold text-sm shrink-0">💡</span>
    <p className="text-xs text-foreground/70 leading-relaxed">{children}</p>
  </div>
);

const Section = ({ icon: Icon, title, children, accent = "primary" }) => (
  <div className="mb-6 print:break-inside-avoid">
    <div className="flex items-center gap-2 mb-3">
      <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${accent === "primary" ? "bg-primary/10" : "bg-blue-100"}`}>
        <Icon className={`w-4 h-4 ${accent === "primary" ? "text-primary" : "text-blue-700"}`} />
      </div>
      <h3 className="text-base font-heading font-bold text-foreground">{title}</h3>
    </div>
    {children}
  </div>
);

export default function GuiaChamados() {
  return (
    <div className="min-h-screen bg-secondary/30">
      {/* Header */}
      <div className="bg-foreground text-white print:bg-white print:text-foreground print:border-b-2 print:border-primary">
        <div className="max-w-4xl mx-auto px-6 py-8 print:py-6">
          <div className="flex items-center justify-between flex-wrap gap-4">
            <div>
              <div className="font-mono-tech text-xs text-primary tracking-widest mb-1 print:text-primary">// GUIA RÁPIDO</div>
              <h1 className="text-2xl font-heading font-bold print:text-foreground">Painel de Chamados — Como Usar</h1>
              <p className="text-sm text-white/60 mt-1 print:text-foreground/60">TEC.IN MSP · Suporte Técnico Gerenciado</p>
            </div>
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-primary text-white font-semibold text-sm hover:bg-primary/90 transition-colors print:hidden"
            >
              <Download className="w-4 h-4" />
              Baixar PDF
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-6 py-8 print:py-4">
        {/* Intro */}
        <div className="bg-white rounded-xl border border-border p-5 mb-8 print:break-inside-avoid">
          <p className="text-sm text-foreground/70 leading-relaxed">
            Este guia mostra como utilizar o painel de chamados da TEC.IN: abrir tickets, acompanhar o status,
            conversar com o técnico, avaliar o atendimento e gerar relatórios. Selecione o perfil correspondente ao seu acesso.
          </p>
        </div>

        {/* ============ GUIA USUÁRIO ============ */}
        <div className="bg-white rounded-xl border-2 border-primary/30 overflow-hidden mb-8 print:break-before-page">
          <div className="bg-primary/10 px-6 py-4 border-b border-primary/20 flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-primary flex items-center justify-center">
              <Users className="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 className="text-lg font-heading font-bold text-foreground">Guia do Usuário</h2>
              <p className="text-xs text-foreground/50">Para clientes que abrem e acompanham chamados</p>
            </div>
          </div>

          <div className="p-6">
            {/* Login */}
            <Section icon={LogIn} title="1. Primeiro Acesso e Login">
              <Step number={1} icon={ClipboardList}>Você receberá um <strong>e-mail de convite</strong> da TEC.IN com um link de cadastro. Clique no link e defina sua senha.</Step>
              <Step number={2} icon={LogIn}>Acesse o painel pelo endereço enviado pela equipe e faça login com seu <strong>e-mail</strong> e <strong>senha</strong>.</Step>
              <Step number={3} icon={RotateCcw}>Esqueceu a senha? Clique em <strong>"Esqueci minha senha"</strong> na tela de login e siga as instruções no e-mail.</Step>
            </Section>

            {/* Abrir chamado */}
            <Section icon={LifeBuoy} title="2. Abrir um Novo Chamado">
              <Step number={1} icon={Eye}>Após o login, acesse a aba <strong>"Chamados"</strong> dentro da sua empresa.</Step>
              <Step number={2} icon={Plus}>Clique no botão <strong>"Novo Chamado"</strong> (botão laranja, canto superior direito).</Step>
              <Step number={3} icon={ClipboardList}>Preencha os campos:</Step>
              <div className="ml-6 mb-2 space-y-1 text-xs text-foreground/60 bg-secondary/30 rounded-lg p-3 print:break-inside-avoid">
                <p>• <strong>Categoria</strong> — escolha a que melhor descreve o problema</p>
                <p>• <strong>Prioridade</strong> — Baixa / Média / Alta / Crítica (indique a urgência)</p>
                <p>• <strong>Máquina</strong> (opcional) — selecione o equipamento com problema</p>
                <p>• <strong>Assunto</strong> — resumo curto do problema</p>
                <p>• <strong>Descrição</strong> — detalhe: o que está acontecendo, quando começou, quais sistemas afetados</p>
                <p>• <strong>Anexos</strong> (opcional) — envie prints, vídeos ou documentos</p>
              </div>
              <Step number={4} icon={CheckCircle}>Clique em <strong>"Abrir Chamado"</strong> e anote o número do ticket exibido (ex: TEC-2026-001234).</Step>
              <Tip>Você também pode abrir chamados pelo WhatsApp clicando no botão verde "Agente de IA" — salve o contato e chame quando precisar, sem precisar entrar no painel.</Tip>
            </Section>

            {/* Acompanhar */}
            <Section icon={MessageCircle} title="3. Acompanhar e Responder um Chamado">
              <Step number={1} icon={Eye}>Na lista de chamados, <strong>clique no chamado</strong> desejado para abrir a conversa.</Step>
              <Step number={2} icon={Send}>Digite sua mensagem no campo inferior e clique no botão de <strong>enviar (➤)</strong> ou aperte Enter.</Step>
              <Step number={3} icon={Paperclip}>Para enviar anexos na mensagem, clique no <strong>clipe (📎)</strong> ao lado do campo de texto.</Step>
            </Section>

            {/* Alterar status */}
            <Section icon={Shield} title="4. Alterar o Status do Chamado">
              <div className="text-xs text-foreground/60 mb-2">Dentro da conversa, você verá botões de status na parte superior:</div>
              <Step number={1} icon={CheckCircle}><strong>Resolver</strong> — marca o chamado como resolvido (vai pedir avaliação).</Step>
              <Step number={2} icon={FileDown}><strong>Fechar</strong> — fecha o chamado definitivamente (também pede avaliação).</Step>
              <div className="flex items-start gap-2 bg-teal-50 border border-teal-200 rounded-lg px-3 py-2 mb-3 print:break-inside-avoid">
                <span className="text-teal-700 font-bold text-sm shrink-0">⚠️</span>
                <p className="text-xs text-teal-700 leading-relaxed">Quando o técnico marcar o status como <strong>"Serviço Concluído"</strong>, você verá o botão <strong>"Finalizar e Avaliar"</strong>. Clique nele para concluir o atendimento.</p>
              </div>
            </Section>

            {/* Avaliar */}
            <Section icon={Star} title="5. Avaliar o Atendimento">
              <Step number={1} icon={Star}>Ao clicar em Resolver ou Fechar, uma janela de avaliação aparecerá com 5 estrelas.</Step>
              <Step number={2} icon={Star}>Selecione de <strong>1 a 5 estrelas</strong>: 1=Péssimo, 2=Ruim, 3=Bom, 4=Ótimo, 5=Excelente.</Step>
              <Step number={3} icon={CheckCircle}>Clique em <strong>"Concluir"</strong>. O chamado será finalizado e não aceitará mais mensagens.</Step>
            </Section>

            {/* Reabrir */}
            <Section icon={RotateCcw} title="6. Reabrir um Chamado">
              <Step number={1} icon={Eye}>Se um chamado resolvido voltar a apresentar problemas, clique nele na aba <strong>"Resolvidos"</strong>.</Step>
              <Step number={2} icon={RotateCcw}>Clique em <strong>"Reabrir Chamado"</strong>. O status volta para Reaberto e você pode enviar mensagens novamente.</Step>
            </Section>
          </div>
        </div>

        {/* ============ GUIA GESTOR ============ */}
        <div className="bg-white rounded-xl border-2 border-blue-300 overflow-hidden print:break-before-page">
          <div className="bg-blue-50 px-6 py-4 border-b border-blue-200 flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-blue-600 flex items-center justify-center">
              <Shield className="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 className="text-lg font-heading font-bold text-foreground">Guia do Gestor (Supervisor)</h2>
              <p className="text-xs text-foreground/50">Funcionalidades de supervisão — além de tudo do usuário</p>
            </div>
          </div>

          <div className="p-6">
            <div className="flex items-start gap-2 bg-blue-50 border border-blue-200 rounded-lg px-3 py-2 mb-5 print:break-inside-avoid">
              <span className="text-blue-700 font-bold text-sm shrink-0">ℹ️</span>
              <p className="text-xs text-blue-700 leading-relaxed">O gestor tem <strong>todas as funcionalidades do usuário</strong> (abrir, responder, avaliar, reabrir) <strong>mais</strong> as seguintes:</p>
            </div>

            {/* Ver todos */}
            <Section icon={Users} title="1. Visualizar Todos os Chamados" accent="blue">
              <Step number={1} icon={Eye}>O gestor vê os chamados de <strong>todos os usuários</strong> da empresa, não apenas os próprios.</Step>
              <Step number={2} icon={ClipboardList}>Na lista, cada chamado mostra quem abriu, a categoria e a data.</Step>
            </Section>

            {/* Filtrar */}
            <Section icon={Filter} title="2. Filtrar Chamados" accent="blue">
              <Step number={1} icon={Filter}>Clique no botão <strong>"Filtros"</strong> (ao lado das abas Abertos/Resolvidos).</Step>
              <Step number={2} icon={Filter}>Use os campos disponíveis:</Step>
              <div className="ml-6 mb-2 space-y-1 text-xs text-foreground/60 bg-secondary/30 rounded-lg p-3 print:break-inside-avoid">
                <p>• <strong>Status</strong> — Aberto, Em Andamento, Reaberto, Resolvido ou Fechado</p>
                <p>• <strong>Usuário</strong> — filtre por quem abriu o chamado</p>
                <p>• <strong>Data inicial</strong> e <strong>Data final</strong> — filtre por período</p>
              </div>
              <Step number={3} icon={RotateCcw}>Para limpar os filtros, clique no <strong>"X"</strong> ao lado de "Filtrar chamados".</Step>
            </Section>

            {/* Selecionar */}
            <Section icon={CheckSquare} title="3. Selecionar Chamados Específicos" accent="blue">
              <Step number={1} icon={CheckSquare}>Com os filtros abertos, role até a seção <strong>"Selecionar chamados para o relatório"</strong>.</Step>
              <Step number={2} icon={CheckSquare}>Você pode <strong>selecionar todos</strong> (clique em "Selecionar todos") ou <strong>marcar individualmente</strong> a caixa ao lado de cada chamado.</Step>
              <Step number={3} icon={RotateCcw}>Clique em <strong>"Limpar seleção"</strong> para desmarcar tudo.</Step>
            </Section>

            {/* Relatório */}
            <Section icon={FileText} title="4. Gerar Relatório (PDF ou CSV)" accent="blue">
              <Step number={1} icon={Download}>Clique no botão <strong>"Baixar ▾"</strong> (canto superior direito, ao lado de Filtros).</Step>
              <Step number={2} icon={FileText}>Escolha o formato:</Step>
              <div className="ml-6 mb-2 space-y-1 text-xs text-foreground/60 bg-secondary/30 rounded-lg p-3 print:break-inside-avoid">
                <p>• <strong>Relatório PDF</strong> — documento formatado com logo e dados da empresa</p>
                <p>• <strong>Exportar CSV</strong> — planilha para abrir no Excel</p>
              </div>
              <Step number={3} icon={CheckCircle}>O arquivo será baixado automaticamente. Se você selecionou chamados específicos, apenas eles serão incluídos; se não selecionou nenhum, todos os filtrados serão incluídos.</Step>
              <Tip>Aplique os filtros (ex: período do mês + status "Resolvido"), depois clique em "Baixar" para gerar um relatório mensal de atendimentos para prestação de contas.</Tip>
            </Section>
          </div>
        </div>

        {/* Footer */}
        <div className="text-center py-6 print:py-3">
          <p className="text-xs text-foreground/40">
            TEC.IN MSP · Suporte Técnico Gerenciado · Sentix IA
          </p>
          <p className="text-xs text-foreground/40 mt-1">
            Dúvidas? Entre em contato pelo painel ou WhatsApp.
          </p>
        </div>
      </div>
    </div>
  );
}