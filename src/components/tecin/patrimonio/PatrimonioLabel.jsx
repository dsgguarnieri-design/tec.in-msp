import React from "react";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { qrCodeUrl } from "@/utils/patrimonio";

const esc = (s = "") => String(s).replace(/</g, "&lt;").replace(/>/g, "&gt;");

export default function PatrimonioLabel({ item, client }) {
  const tag = item?.patrimony_tag || "—";
  const qr = qrCodeUrl(item);
  const logoUrl = client?.logo_url || "";

  const print = () => {
    const w = window.open("", "_blank", "width=300,height=220");
    if (!w) return;
    const logoHtml = logoUrl
      ? `<img class="logo" src="${logoUrl}" />`
      : `<div class="logo-text">${esc(client?.name || "")}</div>`;
    w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>Etiqueta ${esc(tag)}</title>
<style>
@page { size: 40mm 20mm; margin: 0; }
* { box-sizing: border-box; }
body { margin: 0; padding: 1.5mm; font-family: Arial, Helvetica, sans-serif; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.label { width: 37mm; height: 17mm; display: flex; align-items: center; gap: 1.2mm; border: 1px solid #111; padding: 0.8mm; }
.logo { height: 11mm; max-width: 13mm; object-fit: contain; }
.logo-text { height: 11mm; width: 11mm; display:flex; align-items:center; justify-content:center; font-size: 2mm; font-weight:bold; text-align:center; color:#111; line-height:1.05; }
.info { flex: 1; min-width: 0; }
.kicker { font-size: 1.6mm; letter-spacing: 0.3mm; color: #444; line-height: 1; }
.tag { font-size: 4mm; font-weight: bold; letter-spacing: 0.3mm; color: #111; line-height: 1; margin: 0.3mm 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.qr { width: 13mm; height: 13mm; }
@media screen { body { background: #f3f4f6; } .label { margin: 0 auto; } }
</style></head><body>
<div class="label">
  ${logoHtml}
  <div class="info">
    <div class="kicker">PATRIMÔNIO</div>
    <div class="tag">${esc(tag)}</div>
  </div>
  <img class="qr" src="${qr}" />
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
          {logoUrl ? (
            <img src={logoUrl} alt="logo" style={{ height: "11mm", maxWidth: "13mm", objectFit: "contain" }} />
          ) : (
            <div
              className="text-center font-bold text-foreground leading-tight"
              style={{ height: "11mm", width: "11mm", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "2mm", padding: "0.5mm" }}
            >
              {client?.name || ""}
            </div>
          )}
          <div className="flex-1 min-w-0">
            <div className="text-foreground/50" style={{ fontSize: "1.6mm", letterSpacing: "0.3mm", lineHeight: 1 }}>PATRIMÔNIO</div>
            <div
              className="font-bold text-foreground leading-none my-0.5 truncate"
              style={{ fontSize: "4mm", letterSpacing: "0.3mm" }}
            >
              {tag}
            </div>
          </div>
          <img src={qr} alt="QR" style={{ width: "13mm", height: "13mm" }} />
        </div>
      </div>
      <p className="text-xs text-foreground/50 text-center">
        Etiqueta 40×20mm — ideal para PCs, monitores e periféricos. Contém logo, número do patrimônio e QR Code.
      </p>
    </div>
  );
}