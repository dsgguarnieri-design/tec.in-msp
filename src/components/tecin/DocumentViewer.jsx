import React from "react";
import { X, Download, FileText } from "lucide-react";

export default function DocumentViewer({ doc, onClose }) {
  if (!doc) return null;

  const url = doc.file_url;
  const ext = doc.file_name?.split(".").pop()?.toLowerCase() || "";
  const isImage = ["png", "jpg", "jpeg", "gif", "webp", "svg"].includes(ext);
  const isPdf = ext === "pdf";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={onClose}>
      <div
        className="bg-white rounded-xl shadow-xl w-full max-w-4xl max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 p-4 border-b border-border">
          <div className="flex items-center gap-2 min-w-0">
            <FileText className="w-5 h-5 text-primary shrink-0" />
            <span className="text-sm font-medium text-foreground truncate">{doc.file_name}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <a
              href={url}
              download={doc.file_name}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-primary text-white text-sm font-semibold hover:bg-primary/90 transition-colors"
            >
              <Download className="w-4 h-4" />
              Baixar
            </a>
            <button
              onClick={onClose}
              className="p-2 rounded-md hover:bg-secondary transition-colors"
              title="Fechar"
            >
              <X className="w-5 h-5 text-foreground/60" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto p-4 bg-secondary/20">
          {isImage ? (
            <div className="flex items-center justify-center">
              <img src={url} alt={doc.file_name} className="max-w-full max-h-[75vh] rounded-lg" />
            </div>
          ) : isPdf ? (
            <iframe
              src={url}
              title={doc.file_name}
              className="w-full h-[75vh] rounded-lg border border-border bg-white"
            />
          ) : (
            <div className="flex flex-col items-center justify-center py-20 text-center">
              <FileText className="w-16 h-16 text-foreground/20 mb-4" />
              <p className="text-sm text-foreground/60 mb-4">
                Não é possível visualizar este tipo de arquivo no navegador.
              </p>
              <a
                href={url}
                download={doc.file_name}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-primary text-white text-sm font-semibold hover:bg-primary/90 transition-colors"
              >
                <Download className="w-4 h-4" />
                Baixar arquivo
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}