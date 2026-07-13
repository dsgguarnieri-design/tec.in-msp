import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { CheckCircle, XCircle, Loader2 } from "lucide-react";

export default function OAuthCallback() {
  const [status, setStatus] = useState("loading");
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get("code");
    const state = params.get("state");
    const redirectUri = window.location.origin + "/oauth-callback";

    if (!code || !state) {
      setStatus("error");
      setErrorMsg("Parâmetros de autorização ausentes.");
      return;
    }

    base44.functions.invoke("onedriveOAuth", {
      action: "exchangeCode",
      code,
      state,
      redirect_uri: redirectUri,
    })
      .then((res) => {
        if (res.data?.success) {
          setStatus("success");
          window.opener?.postMessage({ type: "onedrive_oauth_success" }, "*");
          setTimeout(() => window.close(), 2000);
        } else {
          setStatus("error");
          setErrorMsg(res.data?.error || "Erro ao trocar código por token.");
          window.opener?.postMessage({ type: "onedrive_oauth_error", error: res.data?.error }, "*");
        }
      })
      .catch((err) => {
        setStatus("error");
        const msg = err?.response?.data?.error || err.message || "Erro de conexão.";
        setErrorMsg(msg);
        window.opener?.postMessage({ type: "onedrive_oauth_error", error: msg }, "*");
      });
  }, []);

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50">
      <div className="text-center p-8 max-w-md">
        {status === "loading" && (
          <>
            <Loader2 className="w-12 h-12 text-primary mx-auto mb-4 animate-spin" />
            <h2 className="text-lg font-semibold text-slate-900">Conectando conta Microsoft...</h2>
          </>
        )}
        {status === "success" && (
          <>
            <CheckCircle className="w-12 h-12 text-green-600 mx-auto mb-4" />
            <h2 className="text-lg font-semibold text-slate-900">Conta conectada!</h2>
            <p className="text-sm text-slate-500 mt-1">Você pode fechar esta janela.</p>
          </>
        )}
        {status === "error" && (
          <>
            <XCircle className="w-12 h-12 text-red-600 mx-auto mb-4" />
            <h2 className="text-lg font-semibold text-slate-900">Erro</h2>
            <p className="text-sm text-slate-500 mt-1">{errorMsg}</p>
          </>
        )}
      </div>
    </div>
  );
}