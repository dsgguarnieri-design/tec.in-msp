import React from "react";
import {
  Download, Filter, FileText, RotateCcw,
  CheckCircle, Shield, Users, ClipboardList,
  Eye, CheckSquare, Search, Bell, Paperclip, StickyNote, History, MessageCircle
} from "lucide-react";

const Step = ({ number, children, icon: Icon }) => (
  <div className="flex gap-3 mb-3">
    <div className="flex flex-col items-center shrink-0">
      <div className="w-7 h-7 rounded-full bg-blue-600 text-white text-xs font-bold flex items-center justify-center">
        {number}
      </div>
      <div className="w-px flex-1 bg-border mt-1" />
    </div>
    <div className="flex items-start gap-2 pb-1">
      {Icon && <Icon className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />}
      <p className="text-sm text-foreground/80 leading-relaxed">{children}</p>
    </div>
  </div>
);

const Tip = ({ children }) => (
  <div className="flex gap-2 items-start bg-blue-50 border border-blue-200 rounded-lg px-3 py-2 mb-4 print:break-inside-avoid">
    <span className="text-blue-600 font-bold text-sm shrink-0">💡</span>
    <p className="text-xs text-foreground/70 leading-relaxed">{children}</p>
  </div>
);

const Section = ({ icon: Icon, title, children }) => (
  <div className="mb-6 print:break-inside-avoid">
    <div className="flex items-center gap-2 mb-3">
      <div className="w-8 h-8 rounded-lg bg-blue-100 flex items-center justify-center">
        <Icon className="w-4 h-4 text-blue-700" />
      </div>
      <h3 className="text-base font-heading font-bold text-foreground">{title}</h3>
    </div>
    {children}
  </div>
);

export default function GuiaChamadosGestor() {
  return (
    <div className="min-h-screen bg-secondary/30">
      {/* Header */}
      <div className="bg-foreground text-white print:bg-white print:text-foreground print:border-b-2 print:border-blue-600">
        <div className="max-w-4xl mx-auto px-6 py-8 print:py-6">
          <div className="flex items-center justify-between flex-wrap gap-4">
            <div>
              <div className="font-mono-tech text-xs text-blue-400 tracking-widest mb-1 print:text-blue-600">// GUIA RÁPIDO</div>
              <h1 className="text-2xl font-heading font-bold print:text-foreground">Painel de Chamados — Guia do Gestor</h1>
              <p className="text-sm text-white/60 mt-1 print:text-foreground/60">TEC.IN MSP · Suporte Técnico Gerenciado</p>
            </div>
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-blue-600 text-white font-semibold text-sm hover:bg-blue-700 transition-colors print:hidden"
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
          <div className="flex gap-2 items-start bg-blue-50 border border-blue-200 rounded-lg px-3 py-2 mb-3">
            <span className="text-blue-700 font-bold text-sm shrink-0">👥</span>
            <p className="text-xs text-blue-700 leading-relaxed">
              <strong>Seu papel (Gestor):</strong> Você é o administrador da empresa — gerente, dono ou responsável
              pela gestão. Tem <strong>todas as funcionalidades do usuário</strong> (abrir, responder, avaliar, reabrir)
              <strong> mais</strong> as funcionalidades de supervisão abaixo:
            </p>
          </div>
          <div className="flex gap-2 items-start bg-secondary/30 border border-border rounded-lg px-3 py-2">
            <span className="text-foreground/60 font-bold text-sm shrink-0">📌</span>
            <p className="text-xs text-foreground/70 leading-relaxed">
              <strong>Nota sobre os papéis:</strong> Os <strong>Usuários</strong> são os colaboradores/funcionários da empresa.
              Os <strong>Gestores</strong> são os administradores da empresa (gerentes, donos). Os <strong>Técnicos</strong> (Admin)
              são a equipe de TI da TEC.IN que resolve e gerencia os chamados.
            </p>
          </div>
        </div>

        {/* Agente de IA */}
        <Section icon={MessageCircle} title="1. Agente de IA pelo WhatsApp">
          <Step number={1} icon={MessageCircle}>No topo da lista de chamados, clique no botão verde <strong>"Agente de IA"</strong> para conectar o assistente de abertura de chamados no WhatsApp.</Step>
          <Step number={2} icon={CheckCircle}>Salve o contato e, sempre que precisar abrir um chamado, basta chamar pelo WhatsApp — sem precisar entrar no painel do site.</Step>
          <Tip>O agente de IA abre chamados automaticamente e preenche os dados para você — agiliza muito o processo de solicitação de suporte.</Tip>
        </Section>

        {/* Ver todos */}
        <Section icon={Users} title="2. Visualizar Todos os Chamados">
          <Step number={1} icon={Eye}>O gestor vê os chamados de <strong>todos os usuários</strong> da empresa, não apenas os próprios.</Step>
          <Step number={2} icon={Bell}>Chamados com mensagens <strong>não lidas</strong> exibem um badge numérico (laranja) — clique para abrir e o contador zera automaticamente.</Step>
          <Step number={3} icon={ClipboardList}>Na lista, cada chamado mostra quem abriu, a categoria, a data, a prioridade e o <strong>tipo de atendimento</strong> (Local ou Remoto).</Step>
        </Section>

        {/* Buscar */}
        <Section icon={Search} title="3. Buscar Chamados">
          <Step number={1} icon={Search}>Use o campo de <strong>busca textual</strong> (canto superior da lista) para encontrar chamados rapidamente.</Step>
          <Step number={2} icon={Search}>A busca filtra por <strong>número do ticket, assunto, descrição, categoria, nome ou e-mail do solicitante</strong>, e técnico designado.</Step>
          <Step number={3} icon={RotateCcw}>Clique no "X" dentro do campo de busca para limpar a pesquisa.</Step>
        </Section>

        {/* Filtrar */}
        <Section icon={Filter} title="4. Filtrar Chamados">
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
        <Section icon={CheckSquare} title="5. Selecionar Chamados Específicos">
          <Step number={1} icon={CheckSquare}>Com os filtros abertos, role até a seção <strong>"Selecionar chamados para o relatório"</strong>.</Step>
          <Step number={2} icon={CheckSquare}>Você pode <strong>selecionar todos</strong> (clique em "Selecionar todos") ou <strong>marcar individualmente</strong> a caixa ao lado de cada chamado.</Step>
          <Step number={3} icon={RotateCcw}>Clique em <strong>"Limpar seleção"</strong> para desmarcar tudo.</Step>
        </Section>

        {/* Relatório */}
        <Section icon={FileText} title="6. Gerar Relatório (PDF ou CSV)">
          <Step number={1} icon={Download}>Clique no botão <strong>"Baixar ▾"</strong> (canto superior direito, ao lado de Filtros).</Step>
          <Step number={2} icon={FileText}>Escolha o formato:</Step>
          <div className="ml-6 mb-2 space-y-1 text-xs text-foreground/60 bg-secondary/30 rounded-lg p-3 print:break-inside-avoid">
            <p>• <strong>Relatório PDF</strong> — documento formatado com logo e dados da empresa</p>
            <p>• <strong>Exportar CSV</strong> — planilha para abrir no Excel</p>
          </div>
          <Step number={3} icon={CheckCircle}>O arquivo será baixado automaticamente. Se você selecionou chamados específicos, apenas eles serão incluídos; se não selecionou nenhum, todos os filtrados serão incluídos.</Step>
          <Tip>Aplique os filtros (ex: período do mês + status "Resolvido"), depois clique em "Baixar" para gerar um relatório mensal de atendimentos para prestação de contas.</Tip>
        </Section>

        {/* Notas internas */}
        <Section icon={StickyNote} title="7. Notas Internas">
          <Step number={1} icon={StickyNote}>Ao responder um chamado, clique no ícone de <strong>nota adesiva (📝)</strong> ao lado do campo de texto para ativar o modo de nota interna.</Step>
          <Step number={2} icon={StickyNote}>No modo ativo, o campo fica com borda âmbar e a mensagem será visível <strong>apenas para técnicos e gestores</strong> — o cliente não recebe a mensagem nem e-mail.</Step>
          <Step number={3} icon={RotateCcw}>Clique novamente no ícone para voltar ao modo de mensagem normal (enviada ao cliente).</Step>
          <Tip>Use notas internas para registrar observações entre a equipe técnica — contexto do problema, próximas etapas, instruções para outros técnicos — sem expor ao cliente.</Tip>
        </Section>

        {/* Histórico */}
        <Section icon={History} title="8. Histórico do Chamado">
          <Step number={1} icon={History}>Dentro da conversa, clique em <strong>"Histórico"</strong> para expandir o painel de alterações do chamado.</Step>
          <Step number={2} icon={History}>O histórico mostra uma <strong>linha do tempo</strong> com todas as mudanças: criação, alterações de status, tipo de atendimento, avaliações e reaberturas.</Step>
          <Step number={3} icon={CheckCircle}>Cada entrada exibe quem fez a alteração, quando e qual foi a mudança — útil para auditoria e acompanhamento.</Step>
        </Section>

        {/* Anexos */}
        <Section icon={Paperclip} title="9. Enviar Anexos na Conversa">
          <Step number={1} icon={Paperclip}>Clique no <strong>clipe (📎)</strong> para selecionar arquivos do computador.</Step>
          <Step number={2} icon={Paperclip}>Ou <strong>arraste e solte</strong> arquivos diretamente sobre a área da conversa — uma borda laranja indica que o soltar é permitido.</Step>
          <Step number={3} icon={CheckCircle}>Múltiplos anexos podem ser enviados de uma vez. As miniaturas aparecem antes do envio para revisão.</Step>
        </Section>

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