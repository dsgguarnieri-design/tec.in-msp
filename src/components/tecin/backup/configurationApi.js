import { base44 } from "@/api/base44Client";
export async function saveBackupConfiguration(kind, id, data, currentPassword) {
  const response = await base44.functions.invoke("saveBackupConfiguration", {kind,id,data,current_password:currentPassword});
  if (!response.data?.success) throw new Error(response.data?.error || "Falha ao salvar configuração");
  return {id:response.data.id};
}
