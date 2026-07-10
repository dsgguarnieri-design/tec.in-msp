import { jsPDF } from "jspdf";

const TEC_LOGO_URL = "https://media.base44.com/images/public/6a4bce411a4d574894ff6f46/40d7a096c_logo2.png";

const STATUS_LABELS = {
  open: "Aberto",
  in_progress: "Em Andamento",
  resolved: "Resolvido",
  closed: "Fechado",
};

const SERVICE_TYPE_LABELS = {
  local: "Local",
  remoto: "Remoto",
};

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

export async function exportTicketsPDF(client, tickets) {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 12;
  const contentWidth = pageWidth - margin * 2;

  // Colors
  const navy = [205, 54, 24];
  const orange = [7, 80, 56];
  const lightGray = [240, 240, 242];
  const midGray = [200, 200, 205];
  const darkText = [40, 40, 50];
  const mutedText = [120, 120, 130];

  // --- Header band ---
  doc.setFillColor(...lightGray);
  doc.rect(0, 0, pageWidth, 38, "F");

  // Load logos
  const [tecLogo, clientLogo] = await Promise.all([
    loadImageAsDataUrl(TEC_LOGO_URL),
    client?.logo_url ? loadImageAsDataUrl(client.logo_url) : Promise.resolve(null),
  ]);

  // TEC.IN logo on the left
  if (tecLogo) {
    const maxH = 22;
    const ratio = tecLogo.width / tecLogo.height;
    const h = maxH;
    const w = h * ratio;
    doc.addImage(tecLogo.dataUrl, "PNG", margin, 8, w, h);
  } else {
    doc.setFontSize(16);
    doc.setTextColor(...orange);
    doc.setFont("helvetica", "bold");
    doc.text("TEC.IN MSP", margin, 20);
  }

  // Client logo on the right
  if (clientLogo) {
    const maxH = 22;
    const maxW = 60;
    const ratio = clientLogo.width / clientLogo.height;
    let h = maxH;
    let w = h * ratio;
    if (w > maxW) {
      w = maxW;
      h = w / ratio;
    }
    doc.addImage(clientLogo.dataUrl, "PNG", pageWidth - margin - w, 8, w, h);
  } else if (client?.name) {
    doc.setFontSize(14);
    doc.setTextColor(...navy);
    doc.setFont("helvetica", "bold");
    doc.text(client.name, pageWidth - margin, 20, { align: "right" });
  }

  // Divider line under header
  doc.setDrawColor(...midGray);
  doc.setLineWidth(0.3);
  doc.line(margin, 42, pageWidth - margin, 42);

  // --- Report title ---
  doc.setFontSize(18);
  doc.setTextColor(...navy);
  doc.setFont("helvetica", "bold");
  doc.text("Relatório de Chamados de Suporte", margin, 52);

  // Client info
  doc.setFontSize(10);
  doc.setTextColor(...mutedText);
  doc.setFont("helvetica", "normal");
  const clientInfo = [
    client?.name ? `Cliente: ${client.name}` : "",
    client?.company ? `Empresa: ${client.company}` : "",
    client?.email ? `E-mail: ${client.email}` : "",
    client?.phone ? `Telefone: ${client.phone}` : "",
  ].filter(Boolean).join("  ·  ");
  if (clientInfo) {
    doc.text(clientInfo, margin, 58);
  }

  // Date generated
  doc.setFontSize(9);
  doc.setTextColor(...mutedText);
  doc.text(
    `Emitido em: ${new Date().toLocaleString("pt-BR")}`,
    pageWidth - margin,
    58,
    { align: "right" }
  );

  // --- Table ---
  const tableTop = clientInfo ? 66 : 60;
  const rowHeight = 8;
  const headers = ["Nº", "Assunto", "Categoria", "Prioridade", "Status", "Atend.", "Técnico", "Avaliação", "Abertura"];

  // Column widths (must sum to contentWidth)
  const colWidths = [22, 65, 30, 25, 28, 20, 35, 25, 35];
  const colX = [];
  let accX = margin;
  colWidths.forEach((w) => {
    colX.push(accX);
    accX += w;
  });

  // Header row
  doc.setFillColor(...navy);
  doc.rect(margin, tableTop, contentWidth, rowHeight, "F");
  doc.setFontSize(8);
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  headers.forEach((h, i) => {
    doc.text(h, colX[i] + 2, tableTop + 5.5);
  });

  // Data rows
  doc.setFont("helvetica", "normal");
  let y = tableTop + rowHeight;
  let altRow = false;

  const formatDate = (d) => (d ? new Date(d).toLocaleDateString("pt-BR") : "—");

  for (const t of tickets) {
    // Page break
    if (y + rowHeight > pageHeight - 20) {
      doc.addPage();
      // Re-draw header row on new page
      doc.setFillColor(...navy);
      doc.rect(margin, margin, contentWidth, rowHeight, "F");
      doc.setFontSize(8);
      doc.setTextColor(255, 255, 255);
      doc.setFont("helvetica", "bold");
      headers.forEach((h, i) => {
        doc.text(h, colX[i] + 2, margin + 5.5);
      });
      doc.setFont("helvetica", "normal");
      y = margin + rowHeight;
      altRow = false;
    }

    // Alternating row background
    if (altRow) {
      doc.setFillColor(...lightGray);
      doc.rect(margin, y, contentWidth, rowHeight, "F");
    }

    doc.setFontSize(7.5);
    doc.setTextColor(...darkText);

    const cells = [
      t.ticket_number || "—",
      t.subject || "—",
      t.category || "—",
      t.priority || "—",
      STATUS_LABELS[t.status] || t.status || "—",
      SERVICE_TYPE_LABELS[t.service_type] || "N/D",
      t.assigned_technician || "—",
      t.satisfaction_rating ? `${t.satisfaction_rating} ★` : "—",
      formatDate(t.created_date),
    ];

    cells.forEach((cell, i) => {
      const colW = colWidths[i];
      const text = String(cell);
      // Truncate text to fit column
      const truncated = doc.splitTextToSize(text, colW - 4)[0];
      doc.text(truncated, colX[i] + 2, y + 5.5);
    });

    // Row border
    doc.setDrawColor(...midGray);
    doc.setLineWidth(0.15);
    doc.line(margin, y + rowHeight, pageWidth - margin, y + rowHeight);

    y += rowHeight;
    altRow = !altRow;
  }

  // --- Footer on every page ---
  const totalPages = doc.internal.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFontSize(7);
    doc.setTextColor(...mutedText);
    doc.setFont("helvetica", "normal");
    doc.text(
      `TEC.IN MSP — Relatório confidencial · Página ${p} de ${totalPages}`,
      pageWidth / 2,
      pageHeight - 6,
      { align: "center" }
    );
  }

  doc.save(`relatorio-chamados-${client?.name || client?.id || "cliente"}.pdf`);
}