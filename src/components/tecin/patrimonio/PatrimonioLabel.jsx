import React from "react";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { qrCodeUrl } from "@/utils/patrimonio";

const esc = (s = "") => String(s)
  .replace(/&/g, "&amp;")
  .replace(/</g, "&lt;")
  .replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;")
  .replace(/'/g, "&#39;");

export default function PatrimonioLabel({ item, client }) {
  const tag = item?.patrimony_tag || "—";
  const qr = qrCodeUrl(item);
  const logoUrl = client?.logo_url || "";

  const print = () => {
    const w = window.open("", "_blank", "width=320,height=220");
    if (!w) return;
    // Apenas URLs http/https são permitidas e o valor é escapado para evitar injeção no atributo src
    const safeLogoUrl = /^https?:\/\//i.test(logoUrl) ? esc(logoUrl) : "";
    const logoHtml = safeLogoUrl
      ? `<img class="logo" src="${safeLogoUrl}" alt="Logo de ${esc(client?.name || "empresa")}" />`
      : `<div class="logo-text">${esc(client?.name || "")}</div>`;
    w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>Etiqueta ${esc(tag)}</title>
<style>
@page { size: 40mm 20mm; margin: 0; }
* { box-sizing: border-box; }
body { margin: 0; padding: 1.5mm; font-family: Arial, Helvetica, sans-serif; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.label { width: 37mm; height: 17mm; display: flex; align-items: center; gap: 1mm; border: 1px solid #111; padding: 1mm; }
.left { flex: 1; min-width: 0; display: flex; flex-direction: column; justify-content: center; gap: 0.4mm; }
.logo { height: 4.5mm; max-width: 22mm; object-fit: contain; }
.logo-text { font-size: 1.9mm; font-weight: bold; color: #111; line-height: 1.05; }
.tag { font-size: 2.6mm; font-weight: bold; color: #111; white-space: nowrap; }
.qr { width: 11mm; height: 11mm; }
@media screen { body { background: #f3f4f6; } .label { margin: 0 auto; } }
</style></head><body>
<div class="label">
  <div class="left">
    ${logoHtml}
    <div class="tag">${esc(tag)}</div>
  </div>
  <img class="qr" src="${qr}" alt="QR Code do patrimônio ${esc(tag)}" />
</div>
<script>window.onload = function(){ setTimeout(function(){ window.print(); }, 350); };</script>
</body></html>`);
    w.document.close();
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button onClick={print}>
          <Printer className="w-4 h-4 mr-1" /> Imprimir etiqueta
        </Button>
      </div>
      <div className="flex justify-center">
        <div
          className="bg-white border-2 border-foreground/80 flex items-center gap-1 p-1 rounded-sm shadow-sm"
          style={{ width: "37mm", height: "17mm" }}
        >
          <div className="flex-1 min-w-0 flex flex-col justify-center gap-0.4">
            {logoUrl ? (
              <img src={logoUrl} alt="logo" style={{ height: "4.5mm", maxWidth: "22mm", objectFit: "contain" }} />
            ) : (
              <div className="font-bold text-foreground leading-tight" style={{ fontSize: "1.9mm" }}>
                {client?.name || ""}
              </div>
            )}
            <div
              className="font-bold text-foreground leading-none whitespace-nowrap"
              style={{ fontSize: "2.6mm" }}
            >
              {tag}
            </div>
          </div>
          <img src={qr} alt="QR" style={{ width: "11mm", height: "11mm" }} />
        </div>
      </div>
      <p className="text-xs text-foreground/50 text-center">
        Etiqueta 40×20mm — ideal para PCs, monitores e periféricos. Contém logo, número do patrimônio e QR Code.
      </p>
    </div>
  );
}