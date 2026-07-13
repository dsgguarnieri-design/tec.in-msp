/**
 * Exporta um array de objetos como arquivo CSV (compativel com Excel)
 * @param {Array<Object>} data - Array de objetos para exportar
 * @param {string} filename - Nome do arquivo (sem extensao)
 * @param {Array<string>} [columns] - Colunas opcionais (nomes das chaves). Se omitido, usa as chaves do primeiro objeto.
 */
export function exportToCSV(data, filename, columns) {
  if (!data || data.length === 0) {
    return;
  }

  const keys = columns || Object.keys(data[0]);

  // Escapar valor para CSV (wrap em aspas se contem virgula, aspas ou quebra de linha)
  const escapeValue = (val) => {
    if (val === null || val === undefined) return "";
    const str = typeof val === "object" ? JSON.stringify(val) : String(val);
    if (str.includes(",") || str.includes('"') || str.includes("\n") || str.includes("\r")) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const header = keys.map(escapeValue).join(",");
  const rows = data.map((row) =>
    keys.map((k) => escapeValue(row[k])).join(",")
  );

  // BOM no inicio para Excel reconhecer UTF-8
  const csv = "\uFEFF" + [header, ...rows].join("\r\n");

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}