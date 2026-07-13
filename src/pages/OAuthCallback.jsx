import React, { useState, useEffect } from "react";
import { CheckCircle, XCircle, Loader2 } from "lucide-react";

export default function OAuthCallback() {
  const [status, setStatus] = useState("loading");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get("code");
    const state = params.get("state");
    const error = params.get("error");

    if (error) {
      setStatus("error");
      window.opener?.postMessage({ type: "onedrive_oauth_error", error: params.get("error_description") || error }, "*");
      setTimeout(() => window.close(), 3000);
      return;
    }

    if (!code || !state) {
      setStatus("error");
      window.opener?.postMessage({ type: "onedrive_oauth_error", error: "Parâmetros de autorização ausentes." }, "*");
      setTimeout(() => window.close(), 3000);
      return;
    }

    window.opener?.postMessage({ type: "onedrive_oauth_callback", code, state }, "*");
    setStatus("success");
    setTimeout(() => window.close(), 2000);
  }, []);

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50">
      <div className="text-center p-8 max-w-md">
        {status === "loading" && (
          <>
            <Loader2 className="w-12 h-12 text-primary mx-auto mb-4 animate-spin" />
            <h2 className="text-lg font-semibold text-slate-900">Processando...</h2>
          </>
        )}
        {status === "success" && (
          <>
            <CheckCircle className="w-12 h-12 text-green-600 mx-auto mb-4" />
            <h2 className="text-lg font-semibold text-slate-900">Autorização recebida!</h2>
            <p className="text-sm text-slate-500 mt-1">Fechando...</p>
          </>
        )}
      </div>
    </div>
  );
}