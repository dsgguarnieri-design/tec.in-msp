import React from "react";
import {
  Download, LifeBuoy, MessageCircle, Star, RotateCcw,
  CheckCircle, Shield, Users, LogIn, ClipboardList, Send, Paperclip,
  Eye, Plus, Search, Bell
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

const Section = ({ icon: Icon, title, children }) => (
  <div className="mb-6 print:break-inside-avoid">
    <div className="flex items-center gap-2 mb-3">
      <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
        <Icon className="w-4 h-4 text-primary" />
      </div>
      <h3 className="text-base font-heading font-bold text-foreground">{title}</h3>
    </div>
    {children}
  </div>
);

export default function GuiaChamadosUsuario() {
  return (
    <div className="min-h-screen bg-secondary/30">
      {/* Header */}
      <div className="bg-foreground text-white print:bg-white print:text-foreground print:border-b-2 print:border-primary">
        <div className="max-w-4xl mx-auto px-6 py-8 print:py-6">
          <div className="flex items-center justify-between flex-wrap gap-4">
            <div>
              <div className="font-mono-tech text-xs text-primary tracking-widest mb-1 print:text-primary">// GUIA RÁPIDO</div>
              <h1 className="text-2xl font-heading font-bold print:text-foreground">Painel de Chamados — Guia do Usuário</h1>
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
          <p className="text-sm text-foreground/70 leading-relaxed mb-3">
            Este guia é para <strong>colaboradores e funcionários</strong> que utilizam o painel de chamados da TEC.IN:
            abrir tickets, acompanhar o status, conversar com o técnico, avaliar o atendimento e reabrir chamados quando necessário.
          </p>
          <div className="flex gap-2 items-start bg-primary/5 border border-primary/20 rounded-lg px-3 py-2 print:break-inside-avoid">
            <span className="text-primary font-bold text-sm shrink-0">👥</span>
            <p className="text-xs text-foreground/70 leading-relaxed">
              <strong>Seu papel (Usuário):</strong> Você é um colaborador/funcionário da empresa e pode abrir chamados,
              acompanhar o status e conversar com o técnico de suporte. Os gestores e técnicos da TEC.IN têm acesso
              adicional para gerenciar e resolver seus chamados.
            </p>
          </div>
        </div>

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

        {/* Buscar e Acompanhar */}
        <Section icon={Search} title="3. Buscar e Acompanhar Chamados">
          <Step number={1} icon={Search}>Use o campo de <strong>busca</strong> (canto superior da lista) para encontrar chamados por número, assunto, descrição ou categoria.</Step>
          <Step number={2} icon={Bell}>Quando o técnico responder, você verá um <strong>badge numérico (laranja)</strong> no chamado indicando quantas mensagens novas você não leu.</Step>
          <Step number={3} icon={Eye}><strong>Clique no chamado</strong> para abrir a conversa — o badge é zerado automaticamente ao abrir.</Step>
          <Step number={4} icon={Send}>Digite sua mensagem no campo inferior e clique no botão de <strong>enviar (➤)</strong> ou aperte Enter.</Step>
        </Section>

        {/* Anexos */}
        <Section icon={Paperclip} title="4. Enviar Anexos na Conversa">
          <Step number={1} icon={Paperclip}>Clique no <strong>clipe (📎)</strong> ao lado do campo de texto para selecionar arquivos do computador.</Step>
          <Step number={2} icon={Paperclip}>Alternativamente, <strong>arraste e solte</strong> arquivos diretamente sobre a área da conversa — uma borda laranja indica que você pode soltar.</Step>
          <Step number={3} icon={CheckCircle}>Os anexos aparecem como miniaturas antes do envio. Clique no "X" de cada miniatura para remover antes de enviar a mensagem.</Step>
          <Tip>Você pode enviar múltiplos arquivos de uma vez — fotos, vídeos, prints ou documentos. Arrastar e soltar é mais rápido para enviar vários anexos.</Tip>
        </Section>

        {/* Alterar status */}
        <Section icon={Shield} title="5. Alterar o Status do Chamado">
          <div className="text-xs text-foreground/60 mb-2">Dentro da conversa, você verá botões de status na parte superior:</div>
          <Step number={1} icon={CheckCircle}><strong>Resolver</strong> — marca o chamado como resolvido e oferece uma avaliação opcional.</Step>
          <Step number={2} icon={CheckCircle}><strong>Fechar</strong> — fecha o chamado definitivamente; a avaliação não é obrigatória.</Step>
          <div className="flex items-start gap-2 bg-teal-50 border border-teal-200 rounded-lg px-3 py-2 mb-3 print:break-inside-avoid">
            <span className="text-teal-700 font-bold text-sm shrink-0">⚠️</span>
            <p className="text-xs text-teal-700 leading-relaxed">Quando o técnico marcar o status como <strong>"Serviço Concluído"</strong>, você verá o botão <strong>"Finalizar e Avaliar"</strong>. Clique nele para concluir o atendimento.</p>
          </div>
        </Section>

        {/* Avaliar */}
        <Section icon={Star} title="6. Avaliar o Atendimento">
          <Step number={1} icon={Star}>Ao clicar em Resolver ou Fechar, uma janela oferece uma avaliação de 1 a 5 estrelas, mas você pode concluir sem avaliar.</Step>
          <Step number={2} icon={Star}>Selecione de <strong>1 a 5 estrelas</strong>: 1=Péssimo, 2=Ruim, 3=Bom, 4=Ótimo, 5=Excelente.</Step>
          <Step number={3} icon={CheckCircle}>Clique em <strong>"Concluir"</strong>. O chamado será finalizado e não aceitará mais mensagens.</Step>
        </Section>

        {/* Reabrir */}
        <Section icon={RotateCcw} title="7. Reabrir um Chamado">
          <Step number={1} icon={Eye}>Se um chamado resolvido voltar a apresentar problemas, clique nele na aba <strong>"Resolvidos"</strong>.</Step>
          <Step number={2} icon={RotateCcw}>Clique em <strong>"Reabrir Chamado"</strong>. O status volta para Reaberto e você pode enviar mensagens novamente.</Step>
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
