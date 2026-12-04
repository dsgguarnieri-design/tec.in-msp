import React, { useState, useRef } from "react";
import { Download, Loader2 } from "lucide-react";
import html2canvas from "html2canvas";

const LOGO_URL = "https://media.base44.com/images/public/6a4bce411a4d574894ff6f46/40d7a096c_logo2.png";
const BANNER_URL = "/brand/sentix-ai-banner.svg";

export default function AssinaturaEmail() {
  const [downloading, setDownloading] = useState(false);
  const fullRef = useRef(null);

  const exportImage = async () => {
    if (!fullRef.current) return;
    setDownloading(true);
    try {
      const canvas = await html2canvas(fullRef.current, {
        scale: 3,
        backgroundColor: "#ffffff",
        useCORS: true,
        logging: false,
      });
      const link = document.createElement("a");
      link.download = "assinatura-tecin.png";
      link.href = canvas.toDataURL("image/png");
      link.click();
    } catch (err) {
      console.error(err);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="min-h-screen bg-secondary/20 py-12 px-6">
      <div className="max-w-2xl mx-auto">
        <div className="text-center mb-8">
          <div className="font-mono-tech text-xs text-primary tracking-widest mb-1">// ASSINATURA DE E-MAIL</div>
          <h1 className="text-2xl font-heading font-bold text-foreground mb-2">Assinatura Profissional</h1>
          <p className="text-sm text-foreground/60">Tudo em uma única imagem — baixe e cole no Outlook.</p>
        </div>

        <div className="mb-6 flex justify-center">
          <button
            onClick={exportImage}
            disabled={downloading}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-md bg-primary text-white font-semibold hover:bg-primary/90 transition-colors disabled:opacity-50"
          >
            {downloading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            {downloading ? "Gerando imagem..." : "Baixar assinatura completa"}
          </button>
        </div>

        <div className="bg-white rounded-xl border border-border p-6 shadow-sm mb-6">
          {/* Bloco único — assinatura + banner + compliance empilhados sem gap */}
          <div ref={fullRef} id="sig-container" className="inline-block bg-white" style={{ padding: 0, margin: 0, fontFamily: "Inter,Arial,sans-serif", lineHeight: 0, fontSize: 0 }}>
            <style>{`#sig-container table, #sig-container td, #sig-container tr, #sig-container tbody, #sig-container div, #sig-container p, #sig-container a { margin: 0 !important; } #sig-container img { display: block; vertical-align: top; } #sig-container .sig-img-row td, #sig-container .sig-img-row a { line-height: 0; font-size: 0; }`}</style>
            <table cellPadding="0" cellSpacing="0" border="0" style={{ borderCollapse: "collapse", margin: 0 }}>
              <tbody>
                {/* 1. Assinatura (logo + texto) */}
                <tr>
                  <td style={{ padding: 0, margin: 0, verticalAlign: "top" }}>
                    <table cellPadding="0" cellSpacing="0" border="0" style={{ borderCollapse: "collapse", margin: 0 }}>
                      <tbody>
                        <tr>
                          <td style={{ paddingRight: "10px", verticalAlign: "middle" }}>
                            <img src={LOGO_URL} alt="TEC.IN MSP" width="70" style={{ display: "block", border: "0" }} crossOrigin="anonymous" />
                          </td>
                          <td style={{ borderLeft: "2px solid #1a365d", paddingLeft: "8px", verticalAlign: "middle", width: "170px" }}>
                            <div style={{ color: "#1a365d", fontSize: "9px", fontWeight: 700, letterSpacing: "0.3px", textTransform: "uppercase", lineHeight: "11px", margin: 0 }}>Douglas Guarnieri</div>
                            <div style={{ color: "#f96f3c", fontSize: "7px", fontWeight: 600, lineHeight: "10px", margin: "0 0 1px 0" }}>Founder | Cloud &amp; Infrastructure Solutions</div>
                            <div style={{ color: "#7f8c8d", fontSize: "6px", lineHeight: "8px", margin: "0 0 2px 0" }}>Microsoft Azure | Microsoft 365 | Cloud Infrastructure | IT Management</div>
                            <div style={{ color: "#7f8c8d", fontSize: "7px", lineHeight: "10px", margin: 0 }}><a href="https://wa.me/551931991671" style={{ color: "#7f8c8d", textDecoration: "none" }}>(19) 3199-1671</a></div>
                            <div style={{ color: "#7f8c8d", fontSize: "7px", lineHeight: "10px", margin: 0 }}><a href="mailto:douglas.guarnieri@tecinmsp.com.br" style={{ color: "#7f8c8d", textDecoration: "none" }}>douglas.guarnieri@tecinmsp.com.br</a></div>
                            <div style={{ color: "#95a5a6", fontSize: "7px", lineHeight: "10px", margin: 0 }}>
                              <a href="https://www.tecinmsp.com.br" style={{ color: "#95a5a6", textDecoration: "none" }}>www.tecinmsp.com.br</a>
                              <span> | </span>
                              <a href="https://www.linkedin.com/in/douglas-guarnieri/" style={{ color: "#95a5a6", textDecoration: "none" }}>linkedin.com/in/douglas-guarnieri</a>
                            </div>
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </td>
                </tr>
                {/* 2. Banner Sentix AI */}
                <tr className="sig-img-row">
                  <td style={{ padding: 0, margin: 0 }}>
                    <a href="https://tecinmsp.com.br/sentix-ia" style={{ display: "block", lineHeight: 0, margin: 0, padding: 0 }}>
                      <img src={BANNER_URL} alt="Sentix AI" width="260" style={{ display: "block", borderRadius: "0", margin: 0, padding: 0 }} crossOrigin="anonymous" />
                    </a>
                  </td>
                </tr>
                {/* 2b. Faixa Sentix AI */}
                <tr>
                  <td style={{ padding: "3px 0 0 0", margin: 0 }}>
                    <table cellPadding="0" cellSpacing="0" border="0" style={{ borderCollapse: "collapse", width: "260px", margin: 0 }}>
                      <tbody>
                        <tr>
                          <td style={{ verticalAlign: "middle", fontFamily: "Inter,Arial,sans-serif" }}>
                            <span style={{ color: "#1a365d", fontSize: "6px", fontWeight: 600, lineHeight: "8px" }}>Sentix AI — Inteligência em Gestão de TI</span>
                          </td>
                          <td style={{ verticalAlign: "middle", textAlign: "right", paddingLeft: "6px" }}>
                            <a href="https://www.tecinmsp.com.br/sentix-ia" style={{ display: "inline-block", backgroundColor: "#f96f3c", color: "#ffffff", fontSize: "6px", fontWeight: 700, lineHeight: "8px", padding: "3px 6px", borderRadius: "3px", textDecoration: "none", whiteSpace: "nowrap", fontFamily: "Inter,Arial,sans-serif" }}>Conheça →</a>
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </td>
                </tr>
                {/* 3. Compliance (LGPD) */}
                <tr>
                  <td style={{ padding: 0, margin: 0 }}>
                    <p style={{ fontSize: "6px", color: "#94a3b8", lineHeight: "8px", margin: 0, maxWidth: "260px", fontFamily: "Inter,Arial,sans-serif" }}>
                      Esta mensagem é confidencial e destinada exclusivamente ao destinatário. O uso não autorizado das informações é proibido conforme a LGPD.
                    </p>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-secondary/30 rounded-lg border border-border p-4">
          <p className="text-xs text-foreground/60 leading-relaxed">
            <strong className="text-foreground/80">Como usar no Outlook:</strong>
            <br />1. Clique em "Baixar assinatura completa"
            <br />2. No Outlook → Assinaturas → cole a imagem
            <br />3. Como é uma única imagem, não há espaçamento extra do Outlook
          </p>
        </div>
      </div>
    </div>
  );
}