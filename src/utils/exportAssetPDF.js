import { jsPDF } from "jspdf";
import { base44 } from "@/api/base44Client";
import { formatDateTime, formatDate } from "@/utils/formatDate";

const TEC_LOGO_URL = "https://media.base44.com/images/public/6a4bce411a4d574894ff6f46/40d7a096c_logo2.png";

const STATUS_LABELS = {
  online: "Online",
  offline: "Offline",
  warning: "Atenção",
};

const HEARTBEAT_TIMEOUT_MS = 15 * 60 * 1000;

function getEffectiveStatus(asset) {
  if (asset.last_seen_at) {
    const lastSeen = new Date(asset.last_seen_at);
    if (!isNaN(lastSeen.getTime())) {
      const elapsed = Date.now() - lastSeen.getTime();
      if (elapsed <= HEARTBEAT_TIMEOUT_MS) return "online";
      return "offline";
    }
  }
  return asset.status || "offline";
}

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

const NAVY = [22, 44, 77];
const ORANGE = [231, 111, 56];
const LIGHT_BG = [248, 249, 251];
const BORDER_GRAY = [220, 222, 228];
const DARK_TEXT = [33, 37, 41];
const MUTED_TEXT = [108, 117, 125];
const SECTION_BG = [243, 244, 246];

export async function exportAssetsPDF({ assets, clients, reportType, clientName }) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 16;
  const contentWidth = pageWidth - margin * 2;

  const clientMap = {};
  clients.forEach((c) => { clientMap[c.id] = c; });

  // Load logos
  const tecLogo = await loadImageAsDataUrl(TEC_LOGO_URL);
  const selectedClient = assets.length > 0 ? clientMap[assets[0].client_id] : null;
  const clientLogo = selectedClient?.logo_url ? await loadImageAsDataUrl(selectedClient.logo_url) : null;

  let y = margin;

  // === COVER PAGE ===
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

  if (clientLogo) {
    const maxH = 20;
    const maxW = 55;
    const ratio = clientLogo.width / clientLogo.height;
    let h = maxH;
    let w = h * ratio;
    if (w > maxW) { w = maxW; h = w / ratio; }
    doc.addImage(clientLogo.dataUrl, "PNG", pageWidth - margin - w, 10, w, h);
  } else if (selectedClient?.name) {
    doc.setFontSize(13);
    doc.setTextColor(...NAVY);
    doc.setFont("helvetica", "bold");
    doc.text(selectedClient.name, pageWidth - margin, 22, { align: "right" });
  }

  y = 50;

  const reportTitle = reportType === "simple" ? "Relatório de Ativos — Simplificado" : "Relatório de Ativos — Completo";
  doc.setFontSize(20);
  doc.setTextColor(...NAVY);
  doc.setFont("helvetica", "bold");
  doc.text(reportTitle, margin, y);
  y += 8;

  const subtitleParts = [clientName || selectedClient?.name || "Todas as empresas"];
  subtitleParts.push(`${assets.length} ativo(s)`);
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

  // === SIMPLE REPORT: summary table ===
  if (reportType === "simple") {
    doc.setFontSize(11);
    doc.setTextColor(...NAVY);
    doc.setFont("helvetica", "bold");
    doc.text("Resumo dos Ativos", margin, y);
    y += 5;

    const colWidths = [30, 45, 35, 25, 25, 22];
    const headers = ["Hostname", "Empresa", "Sistema", "IP Local", "Tipo", "Status"];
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
    for (const asset of assets) {
      if (y + 6 > pageHeight - 16) { doc.addPage(); y = margin; }
      doc.setFillColor(...LIGHT_BG);
      doc.rect(margin, y, contentWidth, 6, "F");
      doc.setTextColor(...DARK_TEXT);
      const client = clientMap[asset.client_id];
      const cells = [
        asset.hostname || "—",
        client?.name || "—",
        asset.operating_system || "—",
        asset.ip_local || "—",
        asset.asset_type || "—",
        STATUS_LABELS[getEffectiveStatus(asset)] || asset.status || "—",
      ];
      cells.forEach((cell, i) => {
        const truncated = doc.splitTextToSize(String(cell), colWidths[i] - 3)[0];
        doc.text(truncated, colX[i] + 1.5, y + 4.5);
      });
      y += 6;
    }
  } else {
    // === COMPLETE REPORT: full details per asset ===
    // Fetch maintenance records for all assets
    const assetsWithMaint = await Promise.all(
      assets.map(async (a) => {
        try {
          const maint = await base44.entities.AssetMaintenance.filter(
            { asset_id: a.id }, "-performed_date", 200
          );
          return { ...a, _maintenances: maint };
        } catch {
          return { ...a, _maintenances: [] };
        }
      })
    );

    for (const asset of assetsWithMaint) {
      // Each asset on a new page
      doc.addPage();
      y = margin;

      const client = clientMap[asset.client_id];
      const effStatus = getEffectiveStatus(asset);

      // Asset header bar
      doc.setFillColor(...NAVY);
      doc.rect(margin, y, contentWidth, 10, "F");
      doc.setFontSize(9);
      doc.setTextColor(255, 255, 255);
      doc.setFont("helvetica", "bold");
      doc.text(asset.hostname || "Ativo", margin + 3, y + 6.5);
      doc.text(STATUS_LABELS[effStatus] || asset.status || "", pageWidth - margin - 3, y + 6.5, { align: "right" });
      y += 15;

      // Type + client subtitle
      doc.setFontSize(9);
      doc.setTextColor(...MUTED_TEXT);
      doc.setFont("helvetica", "normal");
      doc.text(`${asset.asset_type || "—"}  ·  ${client?.name || "—"}`, margin, y);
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
        const valStr = String(value || "—");
        const wrapped = doc.splitTextToSize(valStr, contentWidth - 45);
        doc.text(wrapped[0] || "—", margin + 42, y);
        y += 5;
      };

      // Informações principais
      drawSectionTitle("Informações Principais");
      drawField("Hostname", asset.hostname);
      drawField("Empresa", client?.name);
      drawField("Tipo", asset.asset_type);
      drawField("Sistema Operacional", asset.operating_system);
      drawField("IP Local", asset.ip_local);
      drawField("Status", STATUS_LABELS[effStatus] || asset.status);
      drawField("Registrado pelo Agente", asset.registered_by_agent ? "Sim" : "Não");
      if (asset.agent_version) drawField("Versão do Agente", asset.agent_version);
      y += 3;

      // Hardware
      drawSectionTitle("Hardware");
      drawField("Fabricante", asset.manufacturer);
      drawField("Modelo", asset.model);
      drawField("N° de Série", asset.serial_number);
      drawField("Processador", asset.cpu);
      drawField("Memória RAM", asset.ram);
      drawField("Armazenamento (resumo)", asset.disk);
      y += 3;

      // RAM Modules
      if (asset.ram_modules && asset.ram_modules.length > 0) {
        drawSectionTitle(`Módulos de RAM (${asset.ram_modules.length})`);
        for (const mod of asset.ram_modules) {
          if (y + 6 > pageHeight - 16) { doc.addPage(); y = margin; }
          doc.setFontSize(7.5);
          doc.setTextColor(...DARK_TEXT);
          doc.setFont("helvetica", "normal");
          const parts = [
            mod.bank || "Módulo",
            mod.capacity_gb ? `${mod.capacity_gb} GB` : null,
            mod.speed_mhz ? `${mod.speed_mhz} MHz` : null,
            mod.type,
            mod.form_factor,
            mod.manufacturer,
            mod.part_number,
          ].filter(Boolean);
          const lines = doc.splitTextToSize(parts.join("  ·  "), contentWidth);
          for (const line of lines) {
            if (y + 4 > pageHeight - 16) { doc.addPage(); y = margin; }
            doc.text(line, margin, y);
            y += 4;
          }
        }
        y += 3;
      }

      // Disks
      if (asset.disks && asset.disks.length > 0) {
        drawSectionTitle(`Discos (${asset.disks.length})`);
        for (const disk of asset.disks) {
          if (y + 8 > pageHeight - 16) { doc.addPage(); y = margin; }
          doc.setFontSize(8);
          doc.setTextColor(...DARK_TEXT);
          doc.setFont("helvetica", "bold");
          doc.text(`${disk.name || "Disco"}${disk.label ? ` (${disk.label})` : ""}  ·  ${disk.type || "HD"}`, margin, y);
          y += 4;
          doc.setFont("helvetica", "normal");
          doc.setTextColor(...MUTED_TEXT);
          const diskInfo = [
            disk.total_gb ? `${disk.total_gb} GB total` : null,
            disk.free_gb != null ? `${disk.free_gb} GB livre` : null,
            disk.used_pct != null ? `${disk.used_pct}% usado` : null,
          ].filter(Boolean).join("  ·  ");
          if (diskInfo) {
            doc.text(diskInfo, margin + 3, y);
            y += 4;
          }
        }
        y += 3;
      }

      // Network Adapters
      if (asset.network_adapters && asset.network_adapters.length > 0) {
        drawSectionTitle(`Placas de Rede (${asset.network_adapters.length})`);
        for (const adapter of asset.network_adapters) {
          if (y + 8 > pageHeight - 16) { doc.addPage(); y = margin; }
          doc.setFontSize(8);
          doc.setTextColor(...DARK_TEXT);
          doc.setFont("helvetica", "bold");
          doc.text(`${adapter.name || "Adaptador"}  ·  ${adapter.status || "—"}`, margin, y);
          y += 4;
          doc.setFont("helvetica", "normal");
          doc.setTextColor(...MUTED_TEXT);
          const netInfo = [
            adapter.description,
            adapter.ip_address ? `IP: ${adapter.ip_address}` : null,
            adapter.mac_address ? `MAC: ${adapter.mac_address}` : null,
            adapter.link_speed,
          ].filter(Boolean).join("  ·  ");
          if (netInfo) {
            const lines = doc.splitTextToSize(netInfo, contentWidth - 3);
            for (const line of lines) {
              if (y + 4 > pageHeight - 16) { doc.addPage(); y = margin; }
              doc.text(line, margin + 3, y);
              y += 4;
            }
          }
        }
        y += 3;
      }

      // Installed Programs
      if (asset.installed_programs && asset.installed_programs.length > 0) {
        drawSectionTitle(`Programas Instalados (${asset.installed_programs.length})`);
        for (const prog of asset.installed_programs) {
          if (y + 5 > pageHeight - 16) { doc.addPage(); y = margin; }
          doc.setFontSize(7.5);
          doc.setTextColor(...DARK_TEXT);
          doc.setFont("helvetica", "normal");
          const parts = [
            prog.name,
            prog.version,
            prog.publisher,
            prog.install_date,
          ].filter(Boolean).join("  ·  ");
          const lines = doc.splitTextToSize(parts, contentWidth);
          for (const line of lines) {
            if (y + 4 > pageHeight - 16) { doc.addPage(); y = margin; }
            doc.text(line, margin, y);
            y += 4;
          }
        }
        y += 3;
      }

      // Location & Warranty
      drawSectionTitle("Localização e Garantia");
      drawField("Localização", asset.location);
      drawField("Garantia", asset.warranty_expiration ? formatDate(asset.warranty_expiration) : null);
      drawField("Usuário Windows", asset.logged_in_user);
      drawField("Usuário do Painel", asset.linked_user_email);
      drawField("Visto por Último", asset.last_seen_at ? formatDateTime(asset.last_seen_at) : null);
      if (asset.notes) {
        if (y + 6 > pageHeight - 16) { doc.addPage(); y = margin; }
        doc.setFontSize(8);
        doc.setTextColor(...MUTED_TEXT);
        doc.setFont("helvetica", "bold");
        doc.text("Observações:", margin, y);
        y += 4;
        doc.setFont("helvetica", "normal");
        doc.setTextColor(...DARK_TEXT);
        const noteLines = doc.splitTextToSize(asset.notes, contentWidth);
        for (const line of noteLines) {
          if (y + 4 > pageHeight - 16) { doc.addPage(); y = margin; }
          doc.text(line, margin, y);
          y += 4;
        }
      }
      y += 3;

      // Maintenance History
      if (asset._maintenances && asset._maintenances.length > 0) {
        drawSectionTitle(`Histórico de Manutenções (${asset._maintenances.length})`);
        for (const m of asset._maintenances) {
          if (y + 10 > pageHeight - 16) { doc.addPage(); y = margin; }
          doc.setFillColor(...SECTION_BG);
          const mLines = doc.splitTextToSize(m.description || "", contentWidth - 6);
          const blockH = 6 + mLines.length * 4 + 4;
          doc.rect(margin, y, contentWidth, blockH, "F");
          doc.setFontSize(8);
          doc.setTextColor(...DARK_TEXT);
          doc.setFont("helvetica", "bold");
          doc.text(`${m.maintenance_type || "Manutenção"}  ·  ${m.status || "—"}`, margin + 3, y + 5);
          doc.setFont("helvetica", "normal");
          doc.setTextColor(...MUTED_TEXT);
          let mY = y + 9;
          for (const line of mLines) {
            doc.text(line, margin + 3, mY);
            mY += 4;
          }
          const maintMeta = [
            m.performed_date ? formatDate(m.performed_date) : null,
            m.technician,
            m.cost != null ? `R$ ${Number(m.cost).toFixed(2)}` : null,
          ].filter(Boolean).join("  ·  ");
          if (maintMeta) {
            doc.text(maintMeta, margin + 3, mY);
          }
          y += blockH + 2;
        }
      }
    }
  }

  // Footer on all pages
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
    ? `relatorio-ativos-simples-${clientName || "todos"}.pdf`
    : `relatorio-ativos-completo-${clientName || "todos"}.pdf`;
  doc.save(fileName);
}