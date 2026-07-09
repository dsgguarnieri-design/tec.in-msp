import React, { useState } from "react";
import ReactMarkdown from "react-markdown";
import { ChevronDown, ChevronRight, CheckCircle, XCircle, Loader2, Wrench } from "lucide-react";

const STATUS_CONFIG = {
  pending: { icon: Loader2, label: "Pendente", className: "text-foreground/50", spin: true },
  running: { icon: Loader2, label: "Executando", className: "text-blue-600", spin: true },
  in_progress: { icon: Loader2, label: "Em andamento", className: "text-blue-600", spin: true },
  completed: { icon: CheckCircle, label: "Concluído", className: "text-green-600", spin: false },
  success: { icon: CheckCircle, label: "Sucesso", className: "text-green-600", spin: false },
  failed: { icon: XCircle, label: "Falhou", className: "text-destructive", spin: false },
  error: { icon: XCircle, label: "Erro", className: "text-destructive", spin: false },
};

function FunctionDisplay({ toolCall }) {
  const [expanded, setExpanded] = useState(false);
  const status = STATUS_CONFIG[toolCall.status] || STATUS_CONFIG.pending;
  const StatusIcon = status.icon;
  const isFailed = ["failed", "error"].includes(toolCall.status);

  let parsedArgs = toolCall.arguments_string;
  try { parsedArgs = JSON.parse(toolCall.arguments_string); } catch { /* keep raw */ }

  let parsedResults = toolCall.results;
  if (typeof toolCall.results === "string") {
    try { parsedResults = JSON.parse(toolCall.results); } catch { /* keep raw */ }
  }
  const resultsFailed = typeof parsedResults === "object" && parsedResults !== null && (parsedResults.error || parsedResults.success === false);
  const displayAsFailed = isFailed || resultsFailed;

  const projection = toolCall.display_projection || {};
  const hideDetails = projection.hide_details && projection.details_redacted;

  const displayName = toolCall.name || "Função";
  const statusLabel = displayAsFailed
    ? (projection.error_label || "Falhou")
    : (status.spin ? (projection.active_label || status.label) : (projection.label || status.label));

  return (
    <div className="mt-2 text-xs border border-border rounded-lg overflow-hidden bg-secondary/30">
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-center gap-2 px-3 py-2 hover:bg-secondary/50 transition-colors"
      >
        {hideDetails ? (
          <Wrench className="w-3.5 h-3.5 text-foreground/40 shrink-0" />
        ) : expanded ? (
          <ChevronDown className="w-3.5 h-3.5 text-foreground/40 shrink-0" />
        ) : (
          <ChevronRight className="w-3.5 h-3.5 text-foreground/40 shrink-0" />
        )}
        <span className="font-mono-tech text-foreground/70 truncate flex-1 text-left">{displayName}</span>
        <span className={`flex items-center gap-1 font-medium ${displayAsFailed ? "text-destructive" : status.className}`}>
          <StatusIcon className={`w-3.5 h-3.5 ${status.spin ? "animate-spin" : ""}`} />
          {statusLabel}
        </span>
      </button>
      {!hideDetails && expanded && (
        <div className="px-3 pb-3 space-y-2">
          {parsedArgs && (
            <div>
              <div className="font-semibold text-foreground/50 mb-1">Parâmetros:</div>
              <pre className="bg-background rounded p-2 overflow-x-auto text-foreground/70 text-xs">
                {typeof parsedArgs === "string" ? parsedArgs : JSON.stringify(parsedArgs, null, 2)}
              </pre>
            </div>
          )}
          {parsedResults !== undefined && parsedResults !== null && (
            <div>
              <div className="font-semibold text-foreground/50 mb-1">Resultado:</div>
              <pre className="bg-background rounded p-2 overflow-x-auto text-foreground/70 text-xs">
                {typeof parsedResults === "string" ? parsedResults : JSON.stringify(parsedResults, null, 2)}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function AgentMessageBubble({ message }) {
  const isUser = message.role === "user";

  return (
    <div className={isUser ? "flex justify-end" : "flex justify-start"}>
      <div className={`max-w-[85%] ${isUser ? "" : "w-full"}`}>
        {message.content && (
          isUser ? (
            <div className="bg-primary text-white rounded-2xl rounded-br-sm px-4 py-2.5 text-sm">
              {message.content}
            </div>
          ) : (
            <div className="bg-secondary/60 border border-border rounded-2xl rounded-bl-sm px-4 py-2.5">
              <ReactMarkdown className="text-sm prose prose-sm max-w-none prose-p:my-1 prose-ul:my-1 prose-li:my-0">
                {message.content}
              </ReactMarkdown>
            </div>
          )
        )}
        {message.tool_calls?.map((toolCall, idx) => (
          <FunctionDisplay key={idx} toolCall={toolCall} />
        ))}
      </div>
    </div>
  );
}