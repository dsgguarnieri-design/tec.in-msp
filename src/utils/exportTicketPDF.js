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
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;

  // Colors
  const navy = [205, 54, 24];
  const orange = [7, 80, 56];
  const lightGray = [240, 240, 242];
  const midGray = [200, 200, 205];
  const darkText = [40, 40, 50];
  const mutedText = [120, 120, 130];
  const bubbleAdmin = [230, 235, 245];
  const bubbleClient = [245, 245, 248];

  // Fetch messages for all tickets in parallel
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

  // --- Header band ---
  doc.setFillColor(...lightGray);
  doc.rect(0, 0, pageWidth, 32, "F");

  // Load logos
  const [tecLogo, clientLogo] = await Promise.all([
    loadImageAsDataUrl(TEC_LOGO_URL),
    client?.logo_url ? loadImageAsDataUrl(client.logo_url) : Promise.resolve(null),
  ]);

  // TEC.IN logo on the left
  if (tecLogo) {
    const maxH = 18;
    const ratio = tecLogo.width / tecLogo.height;
    const h = maxH;
    const w = h * ratio;
    doc.addImage(tecLogo.dataUrl, "PNG", margin, 7, w, h);
  } else {
    doc.setFontSize(14);
    doc.setTextColor(...orange);
    doc.setFont("helvetica", "bold");
    doc.text("TEC.IN MSP", margin, 18);
  }

  // Client logo on the right
  if (clientLogo) {
    const maxH = 18;
    const maxW = 50;
    const ratio = clientLogo.width / clientLogo.height;
    let h = maxH;
    let w = h * ratio;
    if (w > maxW) {
      w = maxW;
      h = w / ratio;
    }
    doc.addImage(clientLogo.dataUrl, "PNG", pageWidth - margin - w, 7, w, h);
  } else if (client?.name) {
    doc.setFontSize(12);
    doc.setTextColor(...navy);
    doc.setFont("helvetica", "bold");
    doc.text(client.name, pageWidth - margin, 18, { align: "right" });
  }

  // Divider line under header
  doc.setDrawColor(...midGray);
  doc.setLineWidth(0.3);
  doc.line(margin, 35, pageWidth - margin, 35);

  // --- Report title ---
  doc.setFontSize(16);
  doc.setTextColor(...navy);
  doc.setFont("helvetica", "bold");
  doc.text("Relatório de Chamados de Suporte", margin, 45);

  // Client info
  doc.setFontSize(9);
  doc.setTextColor(...mutedText);
  doc.setFont("helvetica", "normal");
  const clientInfo = [
    client?.name ? `Cliente: ${client.name}` : "",
    client?.company ? `Empresa: ${client.company}` : "",
    client?.email ? `E-mail: ${client.email}` : "",
    client?.phone ? `Telefone: ${client.phone}` : "",
  ].filter(Boolean).join("  ·  ");
  if (clientInfo) {
    doc.text(clientInfo, margin, 50);
  }

  // Date + ticket count
  doc.setFontSize(8);
  doc.setTextColor(...mutedText);
  doc.text(
    `Emitido em: ${new Date().toLocaleString("pt-BR")}  ·  ${tickets.length} chamado(s)`,
    pageWidth - margin,
    50,
    { align: "right" }
  );

  let y = 56;

  // Helper: ensure space, add page if needed
  const ensureSpace = (needed) => {
    if (y + needed > pageHeight - 16) {
      doc.addPage();
      y = margin;
    }
  };

  // Helper: draw wrapped text with optional font settings
  const drawWrappedText = (text, x, maxWidth, lineHeight, fontSize, color, fontStyle = "normal") => {
    doc.setFontSize(fontSize);
    doc.setTextColor(...color);
    doc.setFont("helvetica", fontStyle);
    const lines = doc.splitTextToSize(String(text || ""), maxWidth);
    for (const line of lines) {
      ensureSpace(lineHeight);
      doc.text(line, x, y);
      y += lineHeight;
    }
  };

  // Helper: draw footer on current page
  const drawFooter = () => {
    const pageNum = doc.getCurrentPageInfo().pageNumber;
    const totalPages = doc.internal.getNumberOfPages();
    doc.setFontSize(7);
    doc.setTextColor(...mutedText);
    doc.setFont("helvetica", "normal");
    doc.text(
      `TEC.IN MSP — Relatório confidencial · Página ${pageNum} de ${totalPages}`,
      pageWidth / 2,
      pageHeight - 6,
      { align: "center" }
    );
  };

  const formatDate = (d) => (d ? new Date(d).toLocaleString("pt-BR") : "—");

  // --- Summary table ---
  ensureSpace(14);
  doc.setFillColor(...navy);
  doc.rect(margin, y, contentWidth, 7, "F");
  doc.setFontSize(7.5);
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  const summaryHeaders = ["Nº", "Assunto", "Categoria", "Prioridade", "Status", "Atend.", "Avaliação", "Abertura"];
  const summaryColWidths = [24, 58, 28, 22, 24, 18, 18, 24];
  let accX = margin;
  const summaryColX = summaryColWidths.map((w) => {
    const x = accX;
    accX += w;
    return x;
  });
  summaryHeaders.forEach((h, i) => {
    doc.text(h, summaryColX[i] + 1.5, y + 5);
  });
  y += 7;

  doc.setFont("helvetica", "normal");
  let altRow = false;
  for (const t of tickets) {
    ensureSpace(6);
    if (altRow) {
      doc.setFillColor(...lightGray);
      doc.rect(margin, y, contentWidth, 6, "F");
    }
    doc.setFontSize(7);
    doc.setTextColor(...darkText);
    const cells = [
      t.ticket_number || "—",
      t.subject || "—",
      t.category || "—",
      t.priority || "—",
      STATUS_LABELS[t.status] || t.status || "—",
      SERVICE_TYPE_LABELS[t.service_type] || "N/D",
      t.satisfaction_rating ? `${t.satisfaction_rating} ★` : "—",
      formatDate(t.created_date).split(" ")[0],
    ];
    cells.forEach((cell, i) => {
      const truncated = doc.splitTextToSize(String(cell), summaryColWidths[i] - 3)[0];
      doc.text(truncated, summaryColX[i] + 1.5, y + 4.5);
    });
    doc.setDrawColor(...midGray);
    doc.setLineWidth(0.15);
    doc.line(margin, y + 6, pageWidth - margin, y + 6);
    y += 6;
    altRow = !altRow;
  }

  // --- Detailed sections per ticket ---
  for (const t of ticketsWithMessages) {
    // Page break before each ticket detail
    doc.addPage();
    y = margin;

    // Ticket header bar
    ensureSpace(10);
    doc.setFillColor(...navy);
    doc.rect(margin, y, contentWidth, 9, "F");
    doc.setFontSize(9);
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.text(t.ticket_number || "Chamado", margin + 2, y + 6);
    const statusLabel = STATUS_LABELS[t.status] || t.status || "";
    doc.text(statusLabel, pageWidth - margin - 2, y + 6, { align: "right" });
    y += 9;

    // Subject
    ensureSpace(8);
    drawWrappedText(t.subject || "—", margin, contentWidth, 5.5, 11, darkText, "bold");
    y += 2;

    // Meta info line
    ensureSpace(6);
    const metaParts = [
      t.category ? `Categoria: ${t.category}` : "",
      t.priority ? `Prioridade: ${t.priority}` : "",
      SERVICE_TYPE_LABELS[t.service_type] ? `Atendimento: ${SERVICE_TYPE_LABELS[t.service_type]}` : "",
      t.assigned_technician ? `Técnico: ${t.assigned_technician}` : "",
      `Abertura: ${formatDate(t.created_date)}`,
    ].filter(Boolean);
    drawWrappedText(metaParts.join("  ·  "), margin, contentWidth, 4.5, 7.5, mutedText);
    y += 2;

    // Requester info
    const reqParts = [
      t.opened_by_name ? `Nome: ${t.opened_by_name}` : "",
      t.opened_by_email ? `E-mail: ${t.opened_by_email}` : "",
      t.opened_by_phone ? `Telefone: ${t.opened_by_phone}` : "",
    ].filter(Boolean);
    if (reqParts.length > 0) {
      ensureSpace(6);
      drawWrappedText(`Solicitante — ${reqParts.join("  ·  ")}`, margin, contentWidth, 4.5, 7.5, mutedText);
      y += 2;
    }

    // Section divider
    ensureSpace(4);
    doc.setDrawColor(...midGray);
    doc.setLineWidth(0.2);
    doc.line(margin, y, pageWidth - margin, y);
    y += 4;

    // --- Original description (as first message) ---
    ensureSpace(6);
    doc.setFontSize(7);
    doc.setTextColor(...mutedText);
    doc.setFont("helvetica", "bold");
    const descAuthor = t.opened_by_name || "Cliente";
    doc.text(`${descAuthor}  ·  ${formatDate(t.created_date)}`, margin, y);
    y += 4;

    // Description bubble
    drawWrappedText(t.description || "—", margin, contentWidth, 5, 8.5, darkText, "normal");
    y += 3;

    // --- Conversation messages ---
    const messages = t._messages || [];
    if (messages.length > 0) {
      ensureSpace(6);
      doc.setFontSize(7);
      doc.setTextColor(...mutedText);
      doc.setFont("helvetica", "bold");
      doc.text("Conversa", margin, y);
      y += 4;

      for (const msg of messages) {
        const isTech = msg.author_role === "admin";
        const author = msg.author_name || (isTech ? "Técnico" : "Cliente");

        // Author + timestamp label
        ensureSpace(5);
        doc.setFontSize(7);
        doc.setTextColor(...mutedText);
        doc.setFont("helvetica", "bold");
        doc.text(`${author}${isTech ? " · Técnico" : ""}  ·  ${formatDate(msg.created_date)}`, margin, y);
        y += 4;

        // Message bubble background
        const bubbleStartY = y;
        const lineHeight = 4.8;
        doc.setFontSize(8);
        doc.setFont("helvetica", "normal");
        const lines = doc.splitTextToSize(String(msg.content || ""), contentWidth - 4);
        const bubbleHeight = lines.length * lineHeight + 3;
        ensureSpace(bubbleHeight);
        doc.setFillColor(...(isTech ? bubbleAdmin : bubbleClient));
        doc.rect(margin, y, contentWidth, bubbleHeight, "F");
        doc.setTextColor(...darkText);
        let bubbleY = y + 3.5;
        for (const line of lines) {
          doc.text(line, margin + 2, bubbleY);
          bubbleY += lineHeight;
        }
        y += bubbleHeight + 2;

        // Attachments (images only in PDF)
        const images = (msg.attachments || []).filter((a) => a.file_type?.startsWith("image/"));
        if (images.length > 0) {
          for (const att of images) {
            const imgData = await loadImageAsDataUrl(att.file_url);
            if (imgData) {
              const maxImgW = contentWidth * 0.4;
              const maxImgH = 40;
              const ratio = imgData.width / imgData.height;
              let iw = maxImgW;
              let ih = iw / ratio;
              if (ih > maxImgH) {
                ih = maxImgH;
                iw = ih * ratio;
              }
              ensureSpace(ih + 2);
              try {
                doc.addImage(imgData.dataUrl, "PNG", margin, y, iw, ih);
              } catch {
                // skip broken image
              }
              y += ih + 2;
            }
          }
        }
      }
    }

    // Satisfaction rating
    if (t.satisfaction_rating) {
      ensureSpace(6);
      y += 2;
      doc.setDrawColor(...midGray);
      doc.setLineWidth(0.15);
      doc.line(margin, y, pageWidth - margin, y);
      y += 4;
      doc.setFontSize(8);
      doc.setTextColor(...darkText);
      doc.setFont("helvetica", "bold");
      doc.text(`Avaliação: ${t.satisfaction_rating} estrela(s)`, margin, y);
      y += 5;
      if (t.resolution_feedback) {
        drawWrappedText(`Feedback: ${t.resolution_feedback}`, margin, contentWidth, 4.5, 7.5, mutedText);
      }
    }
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