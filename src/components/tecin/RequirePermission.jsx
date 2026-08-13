import React from "react";
import { usePermission } from "@/hooks/usePermission";
import AccessDenied from "@/components/tecin/AccessDenied";

// Guarda de permissão para envolver o conteúdo de uma página.
// Uso: <RequirePermission permission="assets.read"><Ativos/></RequirePermission>
export default function RequirePermission({ permission, children, fallback }) {
  const { can } = usePermission();
  const keys = Array.isArray(permission) ? permission : [permission];
  const ok = keys.some((k) => can(k));
  if (!ok) return fallback ?? <AccessDenied />;
  return <>{children}</>;
}