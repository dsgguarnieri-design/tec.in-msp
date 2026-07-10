import { jsPDF } from "jspdf";
import { base44 } from "@/api/base44Client";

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
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 16;
  const contentWidth = pageWidth - margin * 2;

  // Palette
  const navy = [22, 44, 77];
  const orange = [231, 111, 56];
  const lightBg = [248, 249, 251];
  const borderGray = [220, 222, 228];
  const darkText = [33, 37, 41];
  const mutedText = [108, 117, 125];
  const adminBg = [229, 242, 255];
  const clientBg = [243, 244, 246];

  // Fetch messages for all tickets
  const ticketsWithMessages = await Promise.all(
    tickets.map(async (t) => {
      try {
        const msgs = await base44.entities.TicketMessage.filter(
          { ticket_id: t.id },
          "created_date",
          500
        );
        return { ...t, _messages: msgs };
      } catch {
        return { ...t, _messages: [] };
      }
    })
  );

  // --- Load logos ---
  const [tecLogo, clientLogo] = await Promise.all([
    loadImageAsDataUrl(TEC_LOGO_URL),
    client?.logo_url ? loadImageAsDataUrl(client.logo_url) : Promise.resolve(null),
  ]);

  let y = margin;

  // ===== PAGE 1: COVER / SUMMARY =====
  // Logo band
  doc.setFillColor(...lightBg);
  doc.rect(0, 0, pageWidth, 40, "F");

  if (tecLogo) {
    const maxH = 20;
    const ratio = tecLogo.width / tecLogo.height;
    const h = maxH;
    const w = h * ratio;
    doc.addImage(tecLogo.dataUrl, "PNG", margin, 10, w, h);
  } else {
    doc.setFontSize(14);
    doc.setTextColor(...orange);
    doc.setFont("helvetica", "bold");
    doc.text("TEC.IN MSP", margin, 22);
  }

  if (clientLogo) {
    const maxH = 20;
    const maxW = 55;
    const ratio = clientLogo.width / clientLogo.height;
    let h = maxH;
    let w = h * ratio;
    if (w > maxW) {
      w = maxW;
      h = w / ratio;
    }
    doc.addImage(clientLogo.dataUrl, "PNG", pageWidth - margin - w, 10, w, h);
  } else if (client?.name) {
    doc.setFontSize(13);
    doc.setTextColor(...navy);
    doc.setFont("helvetica", "bold");
    doc.text(client.name, pageWidth - margin, 22, { align: "right" });
  }

  y = 50;

  // Title
  doc.setFontSize(20);
  doc.setTextColor(...navy);
  doc.setFont("helvetica", "bold");
  doc.text("Relatório de Chamados", margin, y);
  y += 8;

  // Subtitle
  doc.setFontSize(10);
  doc.setTextColor(...mutedText);
  doc.setFont("helvetica", "normal");
  doc.text(
    `${client?.name || "Cliente"}  ·  ${tickets.length} chamado(s)  ·  ${new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}`,
    margin,
    y
  );
  y += 6;

  // Divider
  doc.setDrawColor(...borderGray);
  doc.setLineWidth(0.4);
  doc.line(margin, y, pageWidth - margin, y);
  y += 8;

  // Client info block
  const clientLines = [
    client?.company ? `Empresa: ${client.company}` : null,
    client?.email ? `E-mail: ${client.email}` : null,
    client?.phone ? `Telefone: ${client.phone}` : null,
    client?.observations ? `Observações: ${client.observations}` : null,
  ].filter(Boolean);

  if (clientLines.length > 0) {
    doc.setFontSize(9);
    doc.setTextColor(...darkText);
    doc.setFont("helvetica", "normal");
    for (const line of clientLines) {
      const wrapped = doc.splitTextToSize(line, contentWidth);
      for (const w of wrapped) {
        doc.text(w, margin, y);
        y += 5;
      }
    }
    y += 4;
  }

  // Summary table
  doc.setFontSize(11);
  doc.setTextColor(...navy);
  doc.setFont("helvetica", "bold");
  doc.text("Resumo dos Chamados", margin, y);
  y += 5;

  // Table header
  const colWidths = [26, 60, 28, 22, 24, 24];
  const headers = ["Nº", "Assunto", "Categoria", "Prioridade", "Status", "Abertura"];
  let accX = margin;
  const colX = colWidths.map((w) => {
    const x = accX;
    accX += w;
    return x;
  });

  doc.setFillColor(...navy);
  doc.rect(margin, y, contentWidth, 7, "F");
  doc.setFontSize(7.5);
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  headers.forEach((h, i) => {
    doc.text(h, colX[i] + 1.5, y + 5);
  });
  y += 7;

  // Table rows
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7);
  for (const t of tickets) {
    if (y + 6 > pageHeight - 16) {
      doc.addPage();
      y = margin;
    }
    doc.setFillColor(...lightBg);
    doc.rect(margin, y, contentWidth, 6, "F");
    doc.setTextColor(...darkText);
    const cells = [
      t.ticket_number || "—",
      t.subject || "—",
      t.category || "—",
      t.priority || "—",
      STATUS_LABELS[t.status] || t.status || "—",
      t.created_date ? new Date(t.created_date).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "—",
    ];
    cells.forEach((cell, i) => {
      const truncated = doc.splitTextToSize(String(cell), colWidths[i] - 3)[0];
      doc.text(truncated, colX[i] + 1.5, y + 4.5);
    });
    y += 6;
  }

  // ===== TICKET DETAILS =====
  const fmtDate = (d) => (d ? new Date(d).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "—");

  for (const t of ticketsWithMessages) {
    // Each ticket starts on a fresh page
    doc.addPage();
    y = margin;

    // --- Ticket header ---
    doc.setFillColor(...navy);
    doc.rect(margin, y, contentWidth, 10, "F");
    doc.setFontSize(9);
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.text(t.ticket_number || "Chamado", margin + 3, y + 6.5);
    doc.text(STATUS_LABELS[t.status] || t.status || "", pageWidth - margin - 3, y + 6.5, { align: "right" });
    y += 10 + 5;

    // --- Subject ---
    doc.setFontSize(13);
    doc.setTextColor(...darkText);
    doc.setFont("helvetica", "bold");
    const subjLines = doc.splitTextToSize(t.subject || "—", contentWidth);
    for (const line of subjLines) {
      doc.text(line, margin, y);
      y += 6;
    }
    y += 3;

    // --- Meta grid (2 columns) ---
    doc.setFontSize(8);
    doc.setTextColor(...mutedText);
    doc.setFont("helvetica", "normal");
    const metaLeft = [
      t.category ? `Categoria: ${t.category}` : null,
      t.priority ? `Prioridade: ${t.priority}` : null,
      SERVICE_TYPE_LABELS[t.service_type] ? `Atendimento: ${SERVICE_TYPE_LABELS[t.service_type]}` : null,
    ].filter(Boolean);
    const metaRight = [
      `Abertura: ${fmtDate(t.created_date)}`,
      t.assigned_technician ? `Técnico: ${t.assigned_technician}` : null,
      t.satisfaction_rating ? `Avaliação: ${t.satisfaction_rating}★` : null,
    ].filter(Boolean);

    const colW = contentWidth / 2 - 2;
    const leftX = margin;
    const rightX = margin + contentWidth / 2 + 2;
    let metaY = y;
    const maxMetaLines = Math.max(metaLeft.length, metaRight.length);
    for (let i = 0; i < maxMetaLines; i++) {
      if (metaLeft[i]) doc.text(metaLeft[i], leftX, metaY);
      if (metaRight[i]) doc.text(metaRight[i], rightX, metaY);
      metaY += 5;
    }
    y = metaY + 2;

    // --- Requester ---
    if (t.opened_by_name || t.opened_by_email || t.opened_by_phone) {
      doc.setFontSize(8);
      doc.setTextColor(...darkText);
      doc.setFont("helvetica", "bold");
      doc.text("Solicitante", margin, y);
      y += 5;
      doc.setFont("helvetica", "normal");
      doc.setTextColor(...mutedText);
      const reqParts = [
        t.opened_by_name,
        t.opened_by_email,
        t.opened_by_phone,
      ].filter(Boolean);
      doc.text(reqParts.join("  ·  "), margin, y);
      y += 7;
    }

    // Divider
    doc.setDrawColor(...borderGray);
    doc.setLineWidth(0.3);
    doc.line(margin, y, pageWidth - margin, y);
    y += 6;

    // --- Description ---
    doc.setFontSize(8);
    doc.setTextColor(...mutedText);
    doc.setFont("helvetica", "bold");
    doc.text(`${t.opened_by_name || "Cliente"}  ·  ${fmtDate(t.created_date)}`, margin, y);
    y += 5;

    // Description text
    doc.setFontSize(9.5);
    doc.setTextColor(...darkText);
    doc.setFont("helvetica", "normal");
    const descLines = doc.splitTextToSize(t.description || "—", contentWidth - 6);
    const descHeight = descLines.length * 5 + 6;
    if (y + descHeight > pageHeight - 16) {
      doc.addPage();
      y = margin;
    }
    doc.setFillColor(...clientBg);
    doc.rect(margin, y, contentWidth, descHeight, "F");
    let descY = y + 4.5;
    for (const line of descLines) {
      doc.text(line, margin + 3, descY);
      descY += 5;
    }
    y += descHeight + 4;

    // --- Description attachments ---
    const descImages = (t.attachments || []).filter((a) => a.file_type?.startsWith("image/"));
    if (descImages.length > 0) {
      y = await drawImages(doc, descImages, margin, y, contentWidth, pageHeight);
      y += 3;
    }

    // --- Conversation ---
    const messages = t._messages || [];
    if (messages.length > 0) {
      // Section title
      if (y + 10 > pageHeight - 16) {
        doc.addPage();
        y = margin;
      }
      doc.setFontSize(10);
      doc.setTextColor(...navy);
      doc.setFont("helvetica", "bold");
      doc.text("Conversa", margin, y);
      y += 6;
      doc.setDrawColor(...borderGray);
      doc.setLineWidth(0.3);
      doc.line(margin, y, pageWidth - margin, y);
      y += 6;

      for (const msg of messages) {
        const isTech = msg.author_role === "admin";
        const author = msg.author_name || (isTech ? "Técnico" : "Cliente");

        // Author + date label
        if (y + 6 > pageHeight - 16) {
          doc.addPage();
          y = margin;
        }
        doc.setFontSize(7.5);
        doc.setTextColor(...mutedText);
        doc.setFont("helvetica", "bold");
        doc.text(`${author}${isTech ? " · Técnico" : ""}  ·  ${fmtDate(msg.created_date)}`, margin, y);
        y += 4.5;

        // Message bubble
        doc.setFontSize(9);
        doc.setFont("helvetica", "normal");
        const msgLines = doc.splitTextToSize(String(msg.content || ""), contentWidth - 8);
        const lineH = 5;
        const bubbleH = msgLines.length * lineH + 5;
        if (y + bubbleH > pageHeight - 16) {
          doc.addPage();
          y = margin;
        }
        doc.setFillColor(...(isTech ? adminBg : clientBg));
        doc.rect(margin, y, contentWidth, bubbleH, "F");
        doc.setTextColor(...darkText);
        let bubbleY = y + 4;
        for (const line of msgLines) {
          doc.text(line, margin + 4, bubbleY);
          bubbleY += lineH;
        }
        y += bubbleH + 3;

        // Message image attachments
        const msgImages = (msg.attachments || []).filter((a) => a.file_type?.startsWith("image/"));
        if (msgImages.length > 0) {
          y = await drawImages(doc, msgImages, margin, y, contentWidth, pageHeight);
          y += 2;
        }
      }
    }

    // --- Resolution feedback ---
    if (t.resolution_feedback) {
      if (y + 12 > pageHeight - 16) {
        doc.addPage();
        y = margin;
      }
      y += 3;
      doc.setDrawColor(...borderGray);
      doc.setLineWidth(0.3);
      doc.line(margin, y, pageWidth - margin, y);
      y += 6;
      doc.setFontSize(8);
      doc.setTextColor(...mutedText);
      doc.setFont("helvetica", "bold");
      doc.text(`Feedback do Cliente${t.satisfaction_rating ? ` (${t.satisfaction_rating}★)` : ""}`, margin, y);
      y += 5;
      doc.setFontSize(9);
      doc.setTextColor(...darkText);
      doc.setFont("helvetica", "normal");
      const fbLines = doc.splitTextToSize(t.resolution_feedback, contentWidth);
      for (const line of fbLines) {
        if (y + 5 > pageHeight - 16) {
          doc.addPage();
          y = margin;
        }
        doc.text(line, margin, y);
        y += 5;
      }
    }
  }

  // --- Footer on all pages ---
  const totalPages = doc.internal.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFontSize(7);
    doc.setTextColor(...mutedText);
    doc.setFont("helvetica", "normal");
    doc.text(
      `TEC.IN MSP — Relatório confidencial  ·  Página ${p} de ${totalPages}`,
      pageWidth / 2,
      pageHeight - 7,
      { align: "center" }
    );
  }

  doc.save(`relatorio-chamados-${client?.name || client?.id || "cliente"}.pdf`);
}

// Helper: draw images in a grid, return new Y
async function drawImages(doc, images, margin, startY, contentWidth, pageHeight) {
  let y = startY;
  const gap = 3;
  const maxImgH = 45;
  const cols = images.length >= 3 ? 3 : images.length;
  const cellW = (contentWidth - gap * (cols - 1)) / cols;

  for (let i = 0; i < images.length; i++) {
    const col = i % cols;
    if (col === 0 && i > 0) {
      y += maxImgH + gap;
    }
    if (y + maxImgH > pageHeight - 16) {
      doc.addPage();
      y = margin;
    }
    const att = images[i];
    const imgData = await loadImageAsDataUrl(att.file_url);
    if (imgData) {
      const ratio = imgData.width / imgData.height;
      let iw = cellW;
      let ih = iw / ratio;
      if (ih > maxImgH) {
        ih = maxImgH;
        iw = ih * ratio;
      }
      const x = margin + col * (cellW + gap) + (cellW - iw) / 2;
      try {
        doc.addImage(imgData.dataUrl, "PNG", x, y, iw, ih);
        doc.setDrawColor(200, 202, 208);
        doc.setLineWidth(0.2);
        doc.rect(x, y, iw, ih);
      } catch {
        // skip
      }
    }
  }
  return y + maxImgH + 2;
}