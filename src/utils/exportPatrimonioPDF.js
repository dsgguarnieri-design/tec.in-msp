import { jsPDF } from "jspdf";
import { formatDateTime } from "@/utils/formatDate";
import {
  CATEGORY_LABELS, STATUS_LABELS, formatBRL, formatDate,
  computeDepreciation, warrantyStatus, warrantyLabel,
} from "@/utils/patrimonio";

const TEC_LOGO_URL = "https://media.base44.com/images/public/6a4bce411a4d574894ff6f46/40d7a096c_logo2.png";
const SENTIX_LOGO_URL = "https://media.base44.com/images/public/6a4bce411a4d574894ff6f46/018cc1bde_generated_image.png";

const NAVY = [22, 44, 77];
const ORANGE = [231, 111, 56];
const LIGHT_BG = [248, 249, 251];
const BORDER_GRAY = [220, 222, 228];
const DARK_TEXT = [33, 37, 41];
const MUTED_TEXT = [108, 117, 125];

async function loadImageAsDataUrl(url) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0);
      try {
        resolve({ dataUrl: canvas.toDataURL("image/png"), width: img.naturalWidth, height: img.naturalHeight });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

export async function exportPatrimonioPDF({ items, clients, reportType, clientName }) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 16;
  const contentWidth = pageWidth - margin * 2;

  const clientMap = {};
  clients.forEach((c) => { clientMap[c.id] = c; });

  const [tecLogo, sentixLogo] = await Promise.all([
    loadImageAsDataUrl(TEC_LOGO_URL),
    loadImageAsDataUrl(SENTIX_LOGO_URL),
  ]);

  let y = margin;

  // === CAPA ===
  doc.setFillColor(...LIGHT_BG);
  doc.rect(0, 0, pageWidth, 40, "F");

  if (tecLogo) {
    const maxH = 20;
    const ratio = tecLogo.width / tecLogo.height;
    const h = maxH;
    const w = h * ratio;
    doc.addImage(tecLogo.dataUrl, "PNG", margin, 10, w, h);
  } else {
    doc.setFontSize(14);
    doc.setTextColor(...ORANGE);
    doc.setFont("helvetica", "bold");
    doc.text("TEC.IN MSP", margin, 22);
  }

  if (sentixLogo) {
    const maxH = 20;
    const maxW = 55;
    const ratio = sentixLogo.width / sentixLogo.height;
    let h = maxH;
    let w = h * ratio;
    if (w > maxW) { w = maxW; h = w / ratio; }
    doc.addImage(sentixLogo.dataUrl, "PNG", pageWidth - margin - w, 10, w, h);
  }

  y = 50;

  const reportTitle = reportType === "simple"
    ? "Relatório de Patrimônio — Simplificado"
    : "Relatório de Patrimônio — Completo";
  doc.setFontSize(20);
  doc.setTextColor(...NAVY);
  doc.setFont("helvetica", "bold");
  doc.text(reportTitle, margin, y);
  y += 8;

  const subtitleParts = [clientName || "Todas as empresas"];
  subtitleParts.push(`${items.length} item(ns)`);
  subtitleParts.push(formatDateTime(new Date().toISOString()));

  doc.setFontSize(10);
  doc.setTextColor(...MUTED_TEXT);
  doc.setFont("helvetica", "normal");
  doc.text(subtitleParts.join("  ·  "), margin, y);
  y += 6;

  doc.setDrawColor(...BORDER_GRAY);
  doc.setLineWidth(0.4);
  doc.line(margin, y, pageWidth - margin, y);
  y += 8;

  // === RELATÓRIO SIMPLIFICADO: tabela resumo ===
  if (reportType === "simple") {
    doc.setFontSize(11);
    doc.setTextColor(...NAVY);
    doc.setFont("helvetica", "bold");
    doc.text("Resumo dos Itens", margin, y);
    y += 5;

    const colWidths = [22, 40, 30, 28, 22, 25, 23];
    const headers = ["Etiqueta", "Item", "Empresa", "Local", "Resp.", "Aquisição", "Status"];
    let accX = margin;
    const colX = colWidths.map((w) => { const x = accX; accX += w; return x; });

    doc.setFillColor(...NAVY);
    doc.rect(margin, y, contentWidth, 7, "F");
    doc.setFontSize(7.5);
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    headers.forEach((h, i) => {
      doc.text(h, colX[i] + 1.5, y + 5);
    });
    y += 7;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    for (const it of items) {
      if (y + 6 > pageHeight - 16) { doc.addPage(); y = margin; }
      doc.setFillColor(...LIGHT_BG);
      doc.rect(margin, y, contentWidth, 6, "F");
      doc.setTextColor(...DARK_TEXT);
      const client = clientMap[it.client_id];
      const cells = [
        it.patrimony_tag || "—",
        it.name || "—",
        client?.name || it.client_name || "—",
        it.location || "—",
        it.responsible_person || "—",
        it.purchase_date ? formatDate(it.purchase_date) : "—",
        STATUS_LABELS[it.status] || it.status || "—",
      ];
      cells.forEach((cell, i) => {
        const truncated = doc.splitTextToSize(String(cell), colWidths[i] - 3)[0];
        doc.text(truncated, colX[i] + 1.5, y + 4.5);
      });
      y += 6;
    }
  } else {
    // === RELATÓRIO COMPLETO: detalhes por item ===
    for (const it of items) {
      doc.addPage();
      y = margin;

      const client = clientMap[it.client_id];
      const dep = computeDepreciation(it);
      const warranty = warrantyStatus(it);

      // Cabeçalho do item
      doc.setFillColor(...NAVY);
      doc.rect(margin, y, contentWidth, 10, "F");
      doc.setFontSize(9);
      doc.setTextColor(255, 255, 255);
      doc.setFont("helvetica", "bold");
      doc.text(it.patrimony_tag || it.name || "Item", margin + 3, y + 6.5);
      doc.text(STATUS_LABELS[it.status] || it.status || "", pageWidth - margin - 3, y + 6.5, { align: "right" });
      y += 15;

      // Subtítulo
      doc.setFontSize(9);
      doc.setTextColor(...MUTED_TEXT);
      doc.setFont("helvetica", "normal");
      doc.text(`${CATEGORY_LABELS[it.category] || it.category || "—"}  ·  ${client?.name || it.client_name || "—"}`, margin, y);
      y += 6;

      const drawSectionTitle = (title) => {
        if (y + 8 > pageHeight - 16) { doc.addPage(); y = margin; }
        doc.setFontSize(9);
        doc.setTextColor(...NAVY);
        doc.setFont("helvetica", "bold");
        doc.text(title, margin, y);
        y += 4;
        doc.setDrawColor(...BORDER_GRAY);
        doc.setLineWidth(0.3);
        doc.line(margin, y, pageWidth - margin, y);
        y += 5;
      };

      const drawField = (label, value) => {
        if (y + 5 > pageHeight - 16) { doc.addPage(); y = margin; }
        doc.setFontSize(8);
        doc.setTextColor(...MUTED_TEXT);
        doc.setFont("helvetica", "bold");
        doc.text(`${label}:`, margin, y);
        doc.setFont("helvetica", "normal");
        doc.setTextColor(...DARK_TEXT);
        const valStr = String(value ?? "—");
        const wrapped = doc.splitTextToSize(valStr, contentWidth - 45);
        doc.text(wrapped[0] || "—", margin + 42, y);
        y += 5;
      };

      // Identificação
      drawSectionTitle("Identificação");
      drawField("Etiqueta", it.patrimony_tag);
      drawField("Item", it.name);
      drawField("Categoria", CATEGORY_LABELS[it.category] || it.category);
      drawField("Status", STATUS_LABELS[it.status] || it.status);
      drawField("Empresa", client?.name || it.client_name);
      y += 3;

      // Hardware
      drawSectionTitle("Hardware");
      drawField("Fabricante", it.manufacturer);
      drawField("Modelo", it.model);
      drawField("Nº de série", it.serial_number);
      y += 3;

      // Localização e responsável
      drawSectionTitle("Localização e Responsável");
      drawField("Local", it.location);
      drawField("Responsável", it.responsible_person);
      drawField("E-mail do responsável", it.responsible_email);
      y += 3;

      // Aquisição e valor
      drawSectionTitle("Aquisição e Valor");
      drawField("Data de aquisição", it.purchase_date ? formatDate(it.purchase_date) : null);
      drawField("Valor de aquisição", formatBRL(it.purchase_value));
      drawField("Vida útil (anos)", it.useful_life_years);
      if (dep) {
        drawField("Depreciação acumulada", formatBRL(dep.accumulated));
        drawField("Valor atual", formatBRL(dep.currentValue));
      }
      y += 3;

      // Garantia
      drawSectionTitle("Garantia");
      drawField("Expiração", it.warranty_expiration ? formatDate(it.warranty_expiration) : null);
      if (warranty) {
        drawField("Situação", `${warrantyLabel(warranty.status)}${warranty.status !== "expired" ? ` (${warranty.daysLeft}d)` : ""}`);
      }
      y += 3;

      // Observações
      if (it.notes) {
        drawSectionTitle("Observações");
        const noteLines = doc.splitTextToSize(it.notes, contentWidth);
        doc.setFontSize(8);
        doc.setTextColor(...DARK_TEXT);
        doc.setFont("helvetica", "normal");
        for (const line of noteLines) {
          if (y + 5 > pageHeight - 16) { doc.addPage(); y = margin; }
          doc.text(line, margin, y);
          y += 5;
        }
      }
    }
  }

  // Rodapé em todas as páginas
  const totalPages = doc.internal.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFontSize(7);
    doc.setTextColor(...MUTED_TEXT);
    doc.setFont("helvetica", "normal");
    doc.text(
      `TEC.IN MSP — Relatório confidencial  ·  Página ${p} de ${totalPages}`,
      pageWidth / 2,
      pageHeight - 7,
      { align: "center" }
    );
  }

  const fileName = reportType === "simple"
    ? `relatorio-patrimonio-simples-${clientName || "todos"}.pdf`
    : `relatorio-patrimonio-completo-${clientName || "todos"}.pdf`;
  doc.save(fileName);
}