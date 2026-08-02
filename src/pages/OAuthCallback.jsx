import React, { useEffect, useState } from "react";
import { CheckCircle, Loader2, XCircle } from "lucide-react";

export default function OAuthCallback() {
  const [status, setStatus] = useState("loading");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get("code");
    const state = params.get("state");
    const error = params.get("error");
    const isCalendarHub = state?.startsWith("calendar:");
    const isOutlookCalendar = state?.startsWith("outlook-calendar:");
    const callbackType = isCalendarHub ? "calendar_hub_oauth_callback" : isOutlookCalendar ? "outlook_calendar_oauth_callback" : "onedrive_oauth_callback";
    const errorType = isCalendarHub ? "calendar_hub_oauth_error" : isOutlookCalendar ? "outlook_calendar_oauth_error" : "onedrive_oauth_error";
    const targetOrigin = window.location.origin;

    if (error) {
      setStatus("error");
      window.opener?.postMessage({ type: errorType, error: params.get("error_description") || error }, targetOrigin);
      setTimeout(() => window.close(), 3000);
      return;
    }
    if (!code || !state) {
      setStatus("error");
      window.opener?.postMessage({ type: errorType, error: "Parâmetros de autorização ausentes." }, targetOrigin);
      setTimeout(() => window.close(), 3000);
      return;
    }

    window.opener?.postMessage({ type: callbackType, code, state }, targetOrigin);
    setStatus("success");
    setTimeout(() => window.close(), 2000);
  }, []);

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50">
      <div className="text-center p-8 max-w-md">
        {status === "loading" && <><Loader2 className="w-12 h-12 text-primary mx-auto mb-4 animate-spin" /><h2 className="text-lg font-semibold text-slate-900">Processando...</h2></>}
        {status === "success" && <><CheckCircle className="w-12 h-12 text-green-600 mx-auto mb-4" /><h2 className="text-lg font-semibold text-slate-900">Autorização recebida!</h2><p className="text-sm text-slate-500 mt-1">Fechando...</p></>}
        {status === "error" && <><XCircle className="w-12 h-12 text-red-600 mx-auto mb-4" /><h2 className="text-lg font-semibold text-slate-900">Não foi possível autorizar</h2><p className="text-sm text-slate-500 mt-1">Você pode fechar esta janela.</p></>}
      </div>
    </div>
  );
}
