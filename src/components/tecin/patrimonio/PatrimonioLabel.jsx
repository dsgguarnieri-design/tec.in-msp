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
    const w = window.open("", "_blank", "width=440,height=540");
    if (!w) return;
    const logoHtml = logoUrl
      ? `<img class="logo" src="${logoUrl}" />`
      : `<div class="logo-text">${esc(client?.name || "")}</div>`;
    w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>Etiqueta ${esc(tag)}</title>
<style>
@page { size: 90mm 40mm; margin: 0; }
* { box-sizing: border-box; }
body { margin: 0; padding: 4mm; font-family: Arial, Helvetica, sans-serif; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.label { width: 82mm; height: 32mm; display: flex; align-items: center; gap: 3mm; border: 1.5px solid #111; padding: 2mm; }
.logo { height: 16mm; max-width: 34mm; object-fit: contain; }
.logo-text { height: 16mm; width: 30mm; display:flex; align-items:center; justify-content:center; font-size: 3mm; font-weight:bold; text-align:center; color:#111; }
.info { flex: 1; min-width: 0; }
.kicker { font-size: 2.4mm; letter-spacing: 0.6mm; color: #444; }
.tag { font-size: 7.5mm; font-weight: bold; letter-spacing: 1mm; color: #111; line-height: 1; margin: 0.4mm 0; }
.name { font-size: 2.6mm; color: #222; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.meta { font-size: 2.2mm; color: #555; }
.qr { width: 16mm; height: 16mm; }
@media screen { body { background: #f3f4f6; } .label { margin: 0 auto; } }
</style></head><body>
<div class="label">
  ${logoHtml}
  <div class="info">
    <div class="kicker">PATRIMÔNIO</div>
    <div class="tag">${esc(tag)}</div>
    <div class="name">${esc(item?.name || "")}</div>
    <div class="meta">${esc(item?.location || "")}${item?.responsible_person ? " · " + esc(item.responsible_person) : ""}</div>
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
          className="bg-white border-2 border-foreground/80 flex items-center gap-2 p-2 rounded-sm shadow-sm"
          style={{ width: "82mm", height: "32mm" }}
        >
          {logoUrl ? (
            <img src={logoUrl} alt="logo" style={{ height: "16mm", maxWidth: "34mm", objectFit: "contain" }} />
          ) : (
            <div className="text-center font-bold text-foreground text-[3mm]" style={{ height: "16mm", width: "30mm", display: "flex", alignItems: "center", justifyContent: "center" }}>
              {client?.name || ""}
            </div>
          )}
          <div className="flex-1 min-w-0">
            <div className="text-foreground/50" style={{ fontSize: "2.4mm", letterSpacing: "0.6mm" }}>PATRIMÔNIO</div>
            <div className="font-bold text-foreground leading-none my-0.5" style={{ fontSize: "7.5mm", letterSpacing: "1mm" }}>{tag}</div>
            <div className="text-foreground truncate" style={{ fontSize: "2.6mm" }}>{item?.name || ""}</div>
            <div className="text-foreground/60" style={{ fontSize: "2.2mm" }}>
              {item?.location || ""}{item?.responsible_person ? ` · ${item.responsible_person}` : ""}
            </div>
          </div>
          <img src={qr} alt="QR" style={{ width: "16mm", height: "16mm" }} />
        </div>
      </div>
      <p className="text-xs text-foreground/50 text-center">
        Etiqueta padrão 90×40mm com logo da empresa, número do patrimônio e QR Code.
      </p>
    </div>
  );
}