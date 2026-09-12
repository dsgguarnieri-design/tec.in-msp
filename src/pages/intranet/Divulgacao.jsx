import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Mail, Loader2, Building2, User } from "lucide-react";
import UnderConstruction from "@/components/tecin/UnderConstruction";
import DivulgacaoSendPanel from "@/components/tecin/DivulgacaoSendPanel";
import { usePermission } from "@/hooks/usePermission";

export default function Divulgacao() {
  const { can } = usePermission();
  const canDivulgacaoRead = can("divulgacao.read");
  const canDivulgacaoWrite = can("divulgacao.write");

  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("gestor");
  const [previewName, setPreviewName] = useState("");
  const [previewCompany, setPreviewCompany] = useState("");

  const appUrl = 'https://tecinmsp.com.br';

  useEffect(() => {
    if (!canDivulgacaoRead) { setLoading(false); return; }
    const load = async () => {
      try {
        const data = await base44.entities.Client.list("-created_date", 500);
        setClients(data);
      } catch (err) { console.error(err); }
      finally { setLoading(false); }
    };
    load();
  }, [canDivulgacaoRead]);

  if (!canDivulgacaoRead) return <UnderConstruction />;
  if (loading) return <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>;

  const isGestor = activeTab === "gestor";
  const previewFeatures = isGestor
    ? [
      "Todos os chamados das empresas autorizadas, com filtros e relatórios",
      "Patrimônio e TI Verde para acompanhar bens e ciclo de vida",
      "Cofre, documentos e notificações separados por empresa",
      "Agente de IA pelo WhatsApp para abrir e consultar chamados",
      "Outros módulos disponibilizados conforme as permissões contratadas",
    ]
    : [
      "Seus próprios chamados, mensagens, anexos e histórico",
      "Notificações pessoais e acompanhamento do atendimento",
      "Agente de IA pelo WhatsApp para abrir e consultar chamados",
      "Meu Cofre, documentos e ativos vinculados quando autorizados",
      "Acessibilidade, ajuda interativa e acesso pelo celular",
    ];

  return (
    <div data-tour="divulgacao-page">
      {/* Header */}
      <div data-tour="divulgacao-header" className="mb-6">
        <div className="font-mono-tech text-xs text-primary tracking-widest mb-1">// DIVULGAÇÃO</div>
        <h1 className="text-2xl font-heading font-bold text-foreground">Divulgação da Plataforma SENTIX AI</h1>
        <p className="text-sm text-foreground/60 mt-1">Apresente a plataforma e envie o guia correto para gestores e usuários.</p>
      </div>

      <div data-tour="divulgacao-layout" className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left: Email preview */}
        <div className="bg-card rounded-xl border border-border overflow-hidden">
          <div data-tour="divulgacao-profile" className="flex items-center gap-1 p-3 border-b border-border bg-secondary/30">
            <button
              onClick={() => setActiveTab("gestor")}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-md text-sm font-semibold transition-colors ${activeTab === "gestor" ? "bg-primary text-white" : "text-foreground/60 hover:text-foreground"}`}
            >
              <Building2 className="w-4 h-4" /> Gestor
            </button>
            <button
              onClick={() => setActiveTab("usuario")}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-md text-sm font-semibold transition-colors ${activeTab === "usuario" ? "bg-primary text-white" : "text-foreground/60 hover:text-foreground"}`}
            >
              <User className="w-4 h-4" /> Usuário
            </button>
          </div>

          <div className="p-6">
            <div className="mb-4 pb-4 border-b border-border">
              <div className="flex items-center gap-2 mb-2">
                <Mail className="w-4 h-4 text-primary" />
                <span className="text-xs font-semibold text-foreground/50 uppercase tracking-wide">Prévia do E-mail</span>
              </div>
              <h3 className="text-sm font-heading font-bold text-foreground">
                {isGestor ? "Seu acesso ao SENTIX AI — Guia do Gestor" : "Seu acesso ao SENTIX AI — Guia do Usuário"}
              </h3>
            </div>

            {/* Email body preview */}
            <div className="space-y-4 text-sm">
              <p className="text-foreground/80">
                Olá, <strong className="text-foreground">{previewName || "[Nome do destinatário]"}</strong>!
              </p>
              <p className="text-foreground/70 leading-relaxed">
                Você está recebendo este e-mail como <strong className="text-primary">{isGestor ? 'Gestor' : 'Colaborador'}</strong>
                {previewCompany ? ` da empresa ${previewCompany}` : ''}.
                {isGestor
                  ? ' Como gestor, você acompanhará as empresas autorizadas, seus chamados e os módulos liberados para sua função.'
                  : ' Como colaborador, você poderá acompanhar seus próprios chamados e os recursos autorizados para sua conta.'}
              </p>
              <p className="text-foreground/70 leading-relaxed">
                O <strong className="text-foreground">SENTIX AI</strong>{previewCompany ? ` está disponível para a empresa ${previewCompany}` : ' está disponível para você'}.
                A plataforma reúne suporte, ativos, segurança, cofre, patrimônio, sustentabilidade e outros recursos operacionais em um ambiente organizado por empresa e perfil.
              </p>
              <p className="text-foreground font-semibold">O que você terá acesso:</p>
              <ul className="text-foreground/70 text-sm space-y-1 ml-4">
                {previewFeatures.map((feature) => <li key={feature}>• {feature}</li>)}
              </ul>
              <p className="rounded-lg bg-secondary/40 p-3 text-xs leading-relaxed text-foreground/60">
                Os menus exibidos dependem do perfil, da empresa vinculada e das permissões configuradas. O guia explica tanto os recursos padrão quanto os opcionais.
              </p>
              <div className="bg-primary/5 border-l-4 border-primary rounded-r-lg p-3">
                <p className="text-xs text-foreground/80 leading-relaxed">
                  <strong className="text-primary">Atenção:</strong> Em breve você receberá um e-mail de convite
                  com o link para criar sua conta. Ao receber, clique no link e defina sua senha.
                </p>
              </div>
              <p className="text-foreground font-semibold">Como acessar após o convite:</p>
              <ol className="text-foreground/70 text-sm space-y-1 ml-4 list-decimal">
                <li>Abra o e-mail de convite e clique no link de cadastro</li>
                <li>Defina sua senha de acesso</li>
                <li>Acesse o painel pelo endereço: <span className="text-primary font-medium">https://tecinmsp.com.br/login</span></li>
              </ol>
              <div className="bg-foreground rounded-lg p-4 text-center">
                <p className="text-white/80 text-xs mb-3">📖 Consulte o guia de uso da plataforma:</p>
                <div className="flex flex-col gap-2 items-center">
                  {isGestor ? (
                    <>
                      <div className="inline-block bg-primary text-white px-6 py-2 rounded-md text-xs font-semibold">
                        Guia do Gestor
                      </div>
                      <div className="inline-block bg-white text-foreground px-6 py-2 rounded-md text-xs font-semibold border border-border">
                        Guia do Usuário
                      </div>
                    </>
                  ) : (
                    <div className="inline-block bg-primary text-white px-6 py-2 rounded-md text-xs font-semibold">
                      Guia do Usuário
                    </div>
                  )}
                </div>
                {isGestor && (
                  <p className="text-white/50 text-xs mt-3">
                    O guia do gestor contém informações administrativas avançadas.
                    O guia do usuário explica suporte, notificações, cofre e recursos pessoais.
                  </p>
                )}
              </div>
              <p className="text-foreground/70 text-xs">
                Links dos guias: {isGestor
                  ? <><span className="text-primary">{appUrl}/guia-gestor</span> · <span className="text-primary">{appUrl}/guia-usuario</span></>
                  : <span className="text-primary">{appUrl}/guia-usuario</span>}
              </p>
            </div>
          </div>
        </div>

        {/* Right: Send form */}
        <DivulgacaoSendPanel
          clients={clients}
          role={activeTab}
          canWrite={canDivulgacaoWrite}
          onPreviewChange={(p) => {
            setPreviewName(p.name || "");
            setPreviewCompany(p.company || "");
          }}
        />
      </div>
    </div>
  );
}