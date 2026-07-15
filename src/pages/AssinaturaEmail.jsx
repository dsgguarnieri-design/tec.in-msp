import React, { useState, useRef } from "react";
import { Check, Copy, Mail } from "lucide-react";

const LOGO_URL = "https://media.base44.com/images/public/6a4bce411a4d574894ff6f46/40d7a096c_logo2.png";
const BANNER_URL = "https://media.base44.com/images/public/6a4bce411a4d574894ff6f46/94bb7a6e3_generated_image.png";

const SIGNATURE_HTML = `<table cellpadding="0" cellspacing="0" border="0" style="font-family:'Inter',Arial,sans-serif;">
  <tr>
    <td style="padding-right:16px;vertical-align:middle;">
      <img src="${LOGO_URL}" alt="TEC.IN MSP" width="140" style="display:block;border:0;outline:none;text-decoration:none;">
    </td>
    <td style="border-left:2px solid #1a365d;padding-left:16px;vertical-align:middle;">
      <div style="color:#1a365d;font-size:16px;font-weight:700;letter-spacing:0.5px;text-transform:uppercase;">Douglas Guarnieri</div>
      <div style="color:#f96f3c;font-size:12px;font-weight:600;margin-bottom:6px;">CEO &amp; Founder</div>
      <div style="margin-bottom:3px;">
        <a href="https://wa.me/551931991671" style="color:#7f8c8d;font-size:13px;text-decoration:none;">
          <img src="https://cdn-icons-png.flaticon.com/128/733/733585.png" alt="WhatsApp" width="14" height="14" style="vertical-align:middle;margin-right:4px;">(19) 3199-1671
        </a>
      </div>
      <div style="margin-bottom:3px;">
        <a href="mailto:douglas@tecinmsp.com.br" style="color:#7f8c8d;font-size:13px;text-decoration:none;">douglas@tecinmsp.com.br</a>
      </div>
      <div>
        <a href="https://tecinmsp.com.br" style="color:#95a5a6;font-size:13px;text-decoration:none;">www.tecinmsp.com.br</a>
      </div>
    </td>
  </tr>
  <tr>
    <td colspan="2" style="padding-top:16px;">
      <a href="https://tecinmsp.com.br/sentix-ia" style="text-decoration:none;border:0;outline:none;">
        <img src="${BANNER_URL}" alt="Sentix IA - Inteligência em Gestão de TI" width="480" style="display:block;border:0;outline:none;text-decoration:none;border-radius:6px;">
      </a>
    </td>
  </tr>
  <tr>
    <td colspan="2" style="padding-top:12px;">
      <p style="font-size:10px;color:#bdc3c7;line-height:1.5;margin:0;border-top:1px solid #ecf0f1;padding-top:8px;">
        Esta mensagem é confidencial e destinada exclusivamente ao destinatário. Se você a recebeu por engano, por favor, desconsidere e exclua-a imediatamente. O uso não autorizado das informações contidas nesta mensagem é proibido conforme a Lei Geral de Proteção de Dados (LGPD - Lei nº 13.709/2018).
      </p>
    </td>
  </tr>
</table>`;

export default function AssinaturaEmail() {
  const [copied, setCopied] = useState(false);
  const previewRef = useRef(null);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(SIGNATURE_HTML);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback for older browsers
      const ta = document.createElement("textarea");
      ta.value = SIGNATURE_HTML;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleSelectVisual = () => {
    const range = document.createRange();
    range.selectNodeContents(previewRef.current);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    document.execCommand("copy");
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="min-h-screen bg-secondary/20 py-12 px-6">
      <div className="max-w-2xl mx-auto">
        <div className="text-center mb-8">
          <div className="font-mono-tech text-xs text-primary tracking-widest mb-1">// ASSINATURA DE E-MAIL</div>
          <h1 className="text-2xl font-heading font-bold text-foreground mb-2">Assinatura Profissional</h1>
          <p className="text-sm text-foreground/60">Copie o HTML ou selecione a assinatura visual para colar no seu cliente de e-mail.</p>
        </div>

        <div className="bg-white rounded-xl border border-border p-8 shadow-sm mb-6">
          <h2 className="text-sm font-semibold text-foreground/70 uppercase tracking-wide mb-4 flex items-center gap-2">
            <Mail className="w-4 h-4 text-primary" />
            Pré-visualização
          </h2>
          <div ref={previewRef} className="overflow-x-auto">
            <table cellPadding="0" cellSpacing="0" border="0" style={{ fontFamily: "Inter,Arial,sans-serif" }}>
              <tbody>
                <tr>
                  <td style={{ paddingRight: "16px", verticalAlign: "middle" }}>
                    <img src={LOGO_URL} alt="TEC.IN MSP" width="140" style={{ display: "block", border: "0", outline: "none" }} />
                  </td>
                  <td style={{ borderLeft: "2px solid #1a365d", paddingLeft: "16px", verticalAlign: "middle" }}>
                    <div style={{ color: "#1a365d", fontSize: "16px", fontWeight: 700, letterSpacing: "0.5px", textTransform: "uppercase" }}>Douglas Guarnieri</div>
                    <div style={{ color: "#f96f3c", fontSize: "12px", fontWeight: 600, marginBottom: "6px" }}>CEO &amp; Founder</div>
                    <div style={{ marginBottom: "3px" }}>
                      <a href="https://wa.me/551931991671" style={{ color: "#7f8c8d", fontSize: "13px", textDecoration: "none" }}>
                        <img src="https://cdn-icons-png.flaticon.com/128/733/733585.png" alt="WhatsApp" width="14" height="14" style={{ verticalAlign: "middle", marginRight: "4px" }} />(19) 3199-1671
                      </a>
                    </div>
                    <div style={{ marginBottom: "3px" }}>
                      <a href="mailto:douglas@tecinmsp.com.br" style={{ color: "#7f8c8d", fontSize: "13px", textDecoration: "none" }}>
                        douglas@tecinmsp.com.br
                      </a>
                    </div>
                    <div>
                      <a href="https://tecinmsp.com.br" style={{ color: "#95a5a6", fontSize: "13px", textDecoration: "none" }}>
                        www.tecinmsp.com.br
                      </a>
                    </div>
                  </td>
                </tr>
                <tr>
                  <td colSpan="2" style={{ paddingTop: "16px" }}>
                    <a href="https://tecinmsp.com.br/sentix-ia" style={{ textDecoration: "none", border: "0", outline: "none" }}>
                      <img src={BANNER_URL} alt="Sentix IA - Inteligência em Gestão de TI" width="480" style={{ display: "block", border: "0", outline: "none", borderRadius: "6px" }} />
                    </a>
                  </td>
                </tr>
                <tr>
                  <td colSpan="2" style={{ paddingTop: "12px" }}>
                    <p style={{ fontSize: "10px", color: "#bdc3c7", lineHeight: 1.5, margin: 0, borderTop: "1px solid #ecf0f1", paddingTop: "8px" }}>
                      Esta mensagem é confidencial e destinada exclusivamente ao destinatário. Se você a recebeu por engano, por favor, desconsidere e exclua-a imediatamente. O uso não autorizado das informações contidas nesta mensagem é proibido conforme a Lei Geral de Proteção de Dados (LGPD - Lei nº 13.709/2018).
                    </p>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <button
            onClick={handleCopy}
            className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-md bg-primary text-white font-semibold hover:bg-primary/90 transition-colors"
          >
            {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            {copied ? "Copiado!" : "Copiar HTML"}
          </button>
          <button
            onClick={handleSelectVisual}
            className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-md border border-border text-foreground/70 font-semibold hover:border-primary hover:text-primary transition-colors"
          >
            <Mail className="w-4 h-4" />
            Selecionar Visual (recomendado)
          </button>
        </div>

        <div className="mt-6 bg-secondary/30 rounded-lg border border-border p-4">
          <p className="text-xs text-foreground/60 leading-relaxed">
            <strong className="text-foreground/80">Como usar:</strong>
            <br />• <strong>Gmail:</strong> Configurações → Geral → Assinatura → cole o conteúdo (use "Selecionar Visual" e Ctrl+V)
            <br />• <strong>Outlook:</strong> Arquivo → Opções → E-mail → Assinaturas → cole o conteúdo
            <br />• O mini-banner do Sentix IA é clicável e direciona para a página do produto.
          </p>
        </div>
      </div>
    </div>
  );
}