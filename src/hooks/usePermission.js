import { useAuth } from "@/lib/AuthContext";
import { hasPermission } from "@/utils/permissions";

// Hook de permissões para componentes. `can(key)` retorna o resultado efetivo
// (defaults do perfil + overrides do usuário). Admin sempre true.
export function usePermission() {
  const { user } = useAuth();
  const can = (key) => hasPermission(user, key);
  return { user, can };
}