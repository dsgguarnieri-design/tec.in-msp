import React, { useState, useRef } from "react";
import { Check, Copy, Mail, Download, Loader2 } from "lucide-react";
import html2canvas from "html2canvas";

const LOGO_URL = "https://media.base44.com/images/public/6a4bce411a4d574894ff6f46/40d7a096c_logo2.png";
const BANNER_URL = "https://media.base44.com/images/public/6a4bce411a4d574894ff6f46/94bb7a6e3_generated_image.png";

export default function AssinaturaEmail() {
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(null);
  const sigRef = useRef(null);
  const bannerRef = useRef(null);
  const complianceRef = useRef(null);

  const exportImage = async (ref, name) => {
    if (!ref.current) return;
    setDownloading(name);
    try {
      const canvas = await html2canvas(ref.current, {
        scale: 3,
        backgroundColor: "#ffffff",
        useCORS: true,
        logging: false,
      });
      const link = document.createElement("a");
      link.download = `${name}.png`;
      link.href = canvas.toDataURL("image/png");
      link.click();
    } catch (err) {
      console.error(err);
    } finally {
      setDownloading(null);
    }
  };

  const exportAll = async () => {
    await exportImage(sigRef, "assinatura");
    await exportImage(bannerRef, "banner-sentix");
    await exportImage(complianceRef, "compliance");
  };

  const copyImageUrl = async () => {
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="min-h-screen bg-secondary/20 py-12 px-6">
      <div className="max-w-2xl mx-auto">
        <div className="text-center mb-8">
          <div className="font-mono-tech text-xs text-primary tracking-widest mb-1">// ASSINATURA DE E-MAIL</div>
          <h1 className="text-2xl font-heading font-bold text-foreground mb-2">Assinatura Profissional</h1>
          <p className="text-sm text-foreground/60">Baixe as 3 imagens separadas e cole cada uma empilhada no Outlook para evitar espaçamento.</p>
        </div>

        {/* Botão baixar tudo */}
        <div className="mb-6 flex justify-center">
          <button
            onClick={exportAll}
            disabled={downloading !== null}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-md bg-primary text-white font-semibold hover:bg-primary/90 transition-colors disabled:opacity-50"
          >
            {downloading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            {downloading ? "Gerando imagens..." : "Baixar as 3 imagens"}
          </button>
        </div>

        {/* Imagem 1 - Assinatura */}
        <div className="bg-white rounded-xl border border-border p-6 shadow-sm mb-4">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-foreground/70 uppercase tracking-wide flex items-center gap-2">
              <Mail className="w-4 h-4 text-primary" />
              1. Assinatura
            </h2>
            <button
              onClick={() => exportImage(sigRef, "assinatura")}
              disabled={downloading !== null}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-border text-sm font-medium hover:border-primary hover:text-primary transition-colors disabled:opacity-50"
            >
              {downloading === "assinatura" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              PNG
            </button>
          </div>
          <div ref={sigRef} className="inline-block bg-white" style={{ padding: "2px", fontFamily: "Inter,Arial,sans-serif" }}>
            <table cellPadding="0" cellSpacing="0" border="0" style={{ borderCollapse: "collapse" }}>
              <tbody>
                <tr>
                  <td style={{ paddingRight: "10px", verticalAlign: "middle" }}>
                    <img src={LOGO_URL} alt="TEC.IN MSP" width="70" style={{ display: "block", border: "0" }} crossOrigin="anonymous" />
                  </td>
                  <td style={{ borderLeft: "2px solid #1a365d", paddingLeft: "8px", verticalAlign: "middle" }}>
                    <div style={{ color: "#1a365d", fontSize: "9px", fontWeight: 700, letterSpacing: "0.3px", textTransform: "uppercase", lineHeight: "11px", margin: 0 }}>Douglas Guarnieri</div>
                    <div style={{ color: "#f96f3c", fontSize: "7px", fontWeight: 600, lineHeight: "10px", margin: "0 0 2px 0" }}>CEO &amp; Founder</div>
                    <div style={{ color: "#7f8c8d", fontSize: "7px", lineHeight: "10px", margin: 0 }}><a href="https://wa.me/551931991671" style={{ color: "#7f8c8d", textDecoration: "none" }}>(19) 3199-1671</a></div>
                    <div style={{ color: "#7f8c8d", fontSize: "7px", lineHeight: "10px", margin: 0 }}><a href="mailto:douglas@tecinmsp.com.br" style={{ color: "#7f8c8d", textDecoration: "none" }}>douglas@tecinmsp.com.br</a></div>
                    <div style={{ color: "#95a5a6", fontSize: "7px", lineHeight: "10px", margin: 0 }}><a href="https://tecinmsp.com.br" style={{ color: "#95a5a6", textDecoration: "none" }}>www.tecinmsp.com.br</a></div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* Imagem 2 - Banner Sentix */}
        <div className="bg-white rounded-xl border border-border p-6 shadow-sm mb-4">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-foreground/70 uppercase tracking-wide flex items-center gap-2">
              <Mail className="w-4 h-4 text-primary" />
              2. Banner Sentix IA
            </h2>
            <button
              onClick={() => exportImage(bannerRef, "banner-sentix")}
              disabled={downloading !== null}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-border text-sm font-medium hover:border-primary hover:text-primary transition-colors disabled:opacity-50"
            >
              {downloading === "banner-sentix" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              PNG
            </button>
          </div>
          <div ref={bannerRef} className="inline-block bg-white" style={{ padding: "2px" }}>
            <a href="https://tecinmsp.com.br/sentix-ia">
              <img src={BANNER_URL} alt="Sentix IA" width="200" style={{ display: "block", borderRadius: "4px" }} crossOrigin="anonymous" />
            </a>
          </div>
        </div>

        {/* Imagem 3 - Compliance */}
        <div className="bg-white rounded-xl border border-border p-6 shadow-sm mb-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-foreground/70 uppercase tracking-wide flex items-center gap-2">
              <Mail className="w-4 h-4 text-primary" />
              3. Compliance (LGPD)
            </h2>
            <button
              onClick={() => exportImage(complianceRef, "compliance")}
              disabled={downloading !== null}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-border text-sm font-medium hover:border-primary hover:text-primary transition-colors disabled:opacity-50"
            >
              {downloading === "compliance" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              PNG
            </button>
          </div>
          <div ref={complianceRef} className="inline-block bg-white" style={{ padding: "2px" }}>
            <p style={{ fontSize: "6px", color: "#94a3b8", lineHeight: "8px", margin: 0, maxWidth: "260px", fontFamily: "Inter,Arial,sans-serif" }}>
              Esta mensagem é confidencial e destinada exclusivamente ao destinatário. Se você a recebeu por engano, por favor, desconsidere e exclua-a imediatamente. O uso não autorizado das informações contidas nesta mensagem é proibido conforme a LGPD (Lei nº 13.709/2018).
            </p>
          </div>
        </div>

        <div className="bg-secondary/30 rounded-lg border border-border p-4">
          <p className="text-xs text-foreground/60 leading-relaxed">
            <strong className="text-foreground/80">Como usar no Outlook:</strong>
            <br />1. Clique em "Baixar as 3 imagens" (ou baixe individualmente)
            <br />2. No Outlook → Assinaturas → cole a imagem da assinatura
            <br />3. Posicione o cursor logo abaixo e cole o banner Sentix
            <br />4. Posicione o cursor logo abaixo e cole o compliance
            <br />5. Como são imagens, não há espaçamento extra do Outlook
          </p>
        </div>
      </div>
    </div>
  );
}