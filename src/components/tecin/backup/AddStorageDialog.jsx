import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Download, Monitor, CheckCircle } from "lucide-react";
import { toast } from "@/components/ui/use-toast";

const PROVIDER_PRESETS = {
  "Wasabi": { endpoint: "s3.wasabisys.com", region: "us-east-1" },
  "Backblaze B2": { endpoint: "s3.us-west-000.backblazeb2.com", region: "us-west-000" },
  "AWS S3": { endpoint: "s3.amazonaws.com", region: "us-east-1" },
  "Cloudflare R2": { endpoint: "<account_id>.r2.cloudflarestorage.com", region: "auto" },
  "DigitalOcean Spaces": { endpoint: "<region>.digitaloceanspaces.com", region: "nyc3" },
  "Linode Object Storage": { endpoint: "<region>.linodeobjects.com", region: "us-east-1" },
  "Google Cloud Storage": { endpoint: "storage.googleapis.com", region: "auto" },
  "Vultr Object Storage": { endpoint: "<region>.vultrobjectstorage.com", region: "ewr" },
  "Alibaba OSS": { endpoint: "oss-<region>.aliyuncs.com", region: "us-east-1" },
  "MinIO (Self-hosted)": { endpoint: "", region: "us-east-1" },
};

const STORAGE_TYPES = [
  { value: "s3_compatible", label: "S3-Compatible (Wasabi, B2, AWS)" },
  { value: "tecin_managed", label: "Armazenamento TEC.IN (Gerenciado)" },
  { value: "onedrive", label: "Microsoft OneDrive" },
  { value: "gdrive", label: "Google Drive" },
  { value: "dropbox", label: "Dropbox" },
  { value: "local", label: "Disco Local" },
  { value: "smb_share", label: "Compartilhamento de Rede (SMB)" },
];

export default function AddStorageDialog({ open, onOpenChange, clients, assets, onCreated, editItem }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [downloadingInstaller, setDownloadingInstaller] = useState(false);
  const [oauthLoading, setOauthLoading] = useState(false);
  const [savedStorageId, setSavedStorageId] = useState(null);

  useEffect(() => {
    if (open) {
      setSavedStorageId(editItem?.id || null);
    }
  }, [open, editItem]);

  useEffect(() => {
    const handleMessage = async (event) => {
      if (event.data?.type === "onedrive_oauth_callback") {
        try {
          const res = await base44.functions.invoke("onedriveOAuth", {
            action: "exchangeCode",
            code: event.data.code,
            state: event.data.state,
            redirect_uri: window.location.origin + "/oauth-callback",
          });
          if (res.data?.success) {
            setOauthLoading(false);
            toast({ title: "OneDrive conectado!", description: "Conta Microsoft vinculada com sucesso." });
            onCreated();
            onOpenChange(false);
          } else {
            throw new Error(res.data?.error || "Erro ao trocar código por token.");
          }
        } catch (err) {
          setOauthLoading(false);
          setError(err.message || "Erro ao conectar conta Microsoft.");
        }
      } else if (event.data?.type === "onedrive_oauth_error") {
        setOauthLoading(false);
        setError(event.data.error || "Erro ao conectar conta Microsoft.");
      }
    };
    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [onCreated, onOpenChange]);
  const [form, setForm] = useState(editItem ? {
    client_id: editItem.client_id || "",
    asset_id: editItem.asset_id || "external",
    display_name: editItem.display_name || "",
    storage_type: editItem.storage_type || "s3_compatible",
    provider_label: editItem.provider_label || "Wasabi",
    endpoint: editItem.endpoint || "s3.wasabisys.com",
    region: editItem.region || "us-east-1",
    bucket: editItem.bucket || "",
    access_key_id: editItem.access_key_id || "",
    secret_access_key: editItem.secret_access_key || "",
    subfolder: editItem.subfolder || "",
    storage_quota_gb: editItem.storage_quota_gb || 100,
    local_path: editItem.local_path || "",
    smb_path: editItem.smb_path || "",
    smb_username: editItem.smb_username || "",
    smb_password: editItem.smb_password || "",
    cloud_access_token: editItem.cloud_access_token || "",
  } : {
    client_id: "",
    asset_id: "external",
    display_name: "",
    storage_type: "s3_compatible",
    provider_label: "Wasabi",
    endpoint: "s3.wasabisys.com",
    region: "us-east-1",
    bucket: "",
    access_key_id: "",
    secret_access_key: "",
    subfolder: "",
    storage_quota_gb: 100,
    local_path: "",
    smb_path: "",
    smb_username: "",
    smb_password: "",
    cloud_access_token: "",
  });

  const isS3 = form.storage_type === "s3_compatible";
  const isManaged = form.storage_type === "tecin_managed";
  const isLocal = form.storage_type === "local";
  const isSmb = form.storage_type === "smb_share";
  const isOneDrive = form.storage_type === "onedrive";
  const isGDrive = form.storage_type === "gdrive";
  const isDropbox = form.storage_type === "dropbox";
  const isCloud = isOneDrive || isGDrive || isDropbox;
  const isExternal = form.asset_id === "external";

  const clientAssets = assets.filter(a => a.client_id === form.client_id);

  const handleDownloadInstaller = async () => {
    if (!form.client_id) return;
    setDownloadingInstaller(true);
    setError("");
    try {
      const client = clients.find(c => c.id === form.client_id);
      const res = await base44.functions.invoke("generateAgentScript", { client_id: form.client_id });
      if (res.data?.error) throw new Error(res.data.error);
      const script = res.data?.script;
      if (!script) throw new Error("Script vazio recebido.");
      const blob = new Blob([script], { type: "application/octet-stream" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `instalador-backup-${(client?.name || "cliente").replace(/\s+/g, "-").toLowerCase()}.bat`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast({ title: "Instalador baixado!", description: "Execute na máquina externa para registrá-la." });
    } catch (err) {
      setError(err.message || "Erro ao gerar instalador.");
    } finally {
      setDownloadingInstaller(false);
    }
  };

  const handleOneDriveOAuth = async () => {
    if (!form.client_id || !form.display_name) return;
    setOauthLoading(true);
    setError("");
    try {
      const payload = {
        client_id: form.client_id,
        asset_id: isExternal ? null : form.asset_id,
        display_name: form.display_name,
        storage_type: "onedrive",
        provider_label: "Microsoft OneDrive",
        status: "disconnected",
        subfolder: form.subfolder || "",
        connected_by: "",
      };
      let storageId = editItem?.id || savedStorageId;
      if (storageId) {
        await base44.entities.StorageConnection.update(storageId, payload);
      } else {
        const created = await base44.entities.StorageConnection.create(payload);
        storageId = created.id;
        setSavedStorageId(storageId);
      }
      const res = await base44.functions.invoke("onedriveOAuth", { action: "getAuthUrl", storage_id: storageId, redirect_uri: window.location.origin + "/oauth-callback" });
      const authUrl = res.data?.authUrl;
      if (!authUrl) throw new Error("Não foi possível obter a URL de autenticação.");
      window.open(authUrl, "onedrive_oauth", "width=600,height=700");
      setTimeout(() => setOauthLoading(false), 300000);
    } catch (err) {
      setOauthLoading(false);
      setError(err.message || "Erro ao conectar conta Microsoft.");
    }
  };

  const handleSubmit = async () => {
    if (!form.client_id || !form.display_name) return;
    setLoading(true);
    setError("");
    try {
      const payload = {
        client_id: form.client_id,
        asset_id: isExternal ? null : form.asset_id,
        display_name: form.display_name,
        storage_type: form.storage_type,
        provider_label: isManaged ? "TEC.IN Managed" : (isS3 ? form.provider_label : STORAGE_TYPES.find(t => t.value === form.storage_type)?.label || ""),
        status: "connected",
        connected_by: "",
      };
      if (isS3) {
        payload.endpoint = form.endpoint;
        payload.region = form.region;
        payload.bucket = form.bucket;
        payload.access_key_id = form.access_key_id;
        payload.secret_access_key = form.secret_access_key;
        payload.subfolder = form.subfolder;
      }
      if (isManaged) {
        payload.storage_quota_gb = form.storage_quota_gb;
        payload.storage_used_gb = 0;
      }
      if (isLocal) {
        payload.local_path = form.local_path;
      }
      if (isSmb) {
        payload.smb_path = form.smb_path;
        payload.smb_username = form.smb_username;
        payload.smb_password = form.smb_password;
      }
      if (isCloud) {
        payload.subfolder = form.subfolder;
        payload.cloud_access_token = form.cloud_access_token;
      }
      const existingId = editItem?.id || savedStorageId;
      if (existingId) {
        await base44.entities.StorageConnection.update(existingId, payload);
      } else {
        await base44.entities.StorageConnection.create(payload);
      }
      onCreated();
      onOpenChange(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{editItem ? "Editar Storage" : "Adicionar Storage"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label>Cliente</Label>
            <Select value={form.client_id} onValueChange={v => setForm({ ...form, client_id: v, asset_id: "external" })}>
              <SelectTrigger><SelectValue placeholder="Selecione o cliente" /></SelectTrigger>
              <SelectContent>
                {clients.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          {form.client_id && (
            <div>
              <Label>Máquina (Ativo)</Label>
              <Select value={form.asset_id} onValueChange={v => setForm({ ...form, asset_id: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="external">Máquina externa (fora dos ativos)</SelectItem>
                  {clientAssets.map(a => <SelectItem key={a.id} value={a.id}>{a.hostname}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          )}

          {isExternal && form.client_id && (
            <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 flex items-center gap-3">
              <Monitor className="w-5 h-5 text-amber-600 shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-sm text-amber-900 font-medium">Máquina externa</p>
                <p className="text-xs text-amber-700">Baixe o instalador e execute na máquina para registrá-la como ativo.</p>
              </div>
              <Button size="sm" variant="outline" onClick={handleDownloadInstaller} disabled={downloadingInstaller}>
                <Download className="w-3.5 h-3.5 mr-1" />
                {downloadingInstaller ? "Gerando..." : "Baixar Instalador"}
              </Button>
            </div>
          )}

          <div>
            <Label>Nome de Identificação</Label>
            <Input value={form.display_name} onChange={e => setForm({ ...form, display_name: e.target.value })} placeholder="Ex: Backup Wasabi - Servidor" />
          </div>

          <div>
            <Label>Tipo de Storage</Label>
            <Select value={form.storage_type} onValueChange={v => setForm({ ...form, storage_type: v })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {STORAGE_TYPES.map(t => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          {isS3 && (
            <>
              <div>
                <Label>Provedor</Label>
                <Select value={form.provider_label} onValueChange={v => setForm({ ...form, provider_label: v, ...PROVIDER_PRESETS[v] })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.keys(PROVIDER_PRESETS).map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Endpoint</Label>
                  <Input value={form.endpoint} onChange={e => setForm({ ...form, endpoint: e.target.value })} />
                </div>
                <div>
                  <Label>Região</Label>
                  <Input value={form.region} onChange={e => setForm({ ...form, region: e.target.value })} />
                </div>
              </div>
              <div>
                <Label>Bucket</Label>
                <Input value={form.bucket} onChange={e => setForm({ ...form, bucket: e.target.value })} placeholder="meu-bucket-backup" />
              </div>
              <div>
                <Label>Subpasta (opcional)</Label>
                <Input value={form.subfolder} onChange={e => setForm({ ...form, subfolder: e.target.value })} placeholder="backups/cliente-x" />
              </div>
              <div>
                <Label>Access Key ID</Label>
                <Input value={form.access_key_id} onChange={e => setForm({ ...form, access_key_id: e.target.value })} />
              </div>
              <div>
                <Label>Secret Access Key</Label>
                <Input type="password" value={form.secret_access_key} onChange={e => setForm({ ...form, secret_access_key: e.target.value })} />
              </div>
            </>
          )}

          {isManaged && (
            <div>
              <Label>Cota em GB</Label>
              <Input type="number" value={form.storage_quota_gb} onChange={e => setForm({ ...form, storage_quota_gb: Number(e.target.value) })} />
            </div>
          )}

          {isOneDrive && (
            <>
              <div>
                {form.cloud_access_token ? (
                  <div className="flex items-center gap-2 bg-green-50 border border-green-200 rounded-lg p-3">
                    <CheckCircle className="w-5 h-5 text-green-600 shrink-0" />
                    <span className="text-sm text-green-900 font-medium flex-1">Conta Microsoft conectada</span>
                    <Button size="sm" variant="outline" onClick={handleOneDriveOAuth} disabled={oauthLoading}>
                      {oauthLoading ? "Conectando..." : "Reconectar"}
                    </Button>
                  </div>
                ) : (
                  <Button variant="outline" className="w-full justify-start" onClick={handleOneDriveOAuth} disabled={oauthLoading || !form.client_id || !form.display_name}>
                    {oauthLoading ? "Aguarde..." : "Conectar Conta Microsoft"}
                  </Button>
                )}
                <p className="text-xs text-foreground/50 mt-1">Faça login com e-mail e senha da sua conta Microsoft para conectar o OneDrive automaticamente. O token é renovado sozinho.</p>
              </div>
              <div>
                <Label>Pasta no OneDrive (opcional)</Label>
                <Input value={form.subfolder} onChange={e => setForm({ ...form, subfolder: e.target.value })} placeholder="Backups/Cliente" />
              </div>
            </>
          )}

          {isGDrive && (
            <>
              <div>
                <Label>Token de Acesso (Bearer Token)</Label>
                <Input type="password" value={form.cloud_access_token} onChange={e => setForm({ ...form, cloud_access_token: e.target.value })} placeholder="ya29..." />
                <p className="text-xs text-foreground/50 mt-1">Gere um token em console.developers.google.com com escopo drive.file</p>
              </div>
              <div>
                <Label>Pasta no Google Drive (opcional)</Label>
                <Input value={form.subfolder} onChange={e => setForm({ ...form, subfolder: e.target.value })} placeholder="Backups/Cliente" />
              </div>
            </>
          )}

          {isDropbox && (
            <>
              <div>
                <Label>Token de Acesso (Dropbox)</Label>
                <Input type="password" value={form.cloud_access_token} onChange={e => setForm({ ...form, cloud_access_token: e.target.value })} placeholder="sl.B..." />
              </div>
              <div>
                <Label>Pasta no Dropbox (opcional)</Label>
                <Input value={form.subfolder} onChange={e => setForm({ ...form, subfolder: e.target.value })} placeholder="Backups/Cliente" />
              </div>
            </>
          )}

          {isLocal && (
            <div>
              <Label>Caminho Local</Label>
              <Input value={form.local_path} onChange={e => setForm({ ...form, local_path: e.target.value })} placeholder="D:\Backups" />
              <p className="text-xs text-foreground/50 mt-1">O backup será salvo localmente na máquina onde o agente está instalado.</p>
            </div>
          )}

          {isSmb && (
            <>
              <div>
                <Label>Caminho UNC do Compartilhamento</Label>
                <Input value={form.smb_path} onChange={e => setForm({ ...form, smb_path: e.target.value })} placeholder="\\servidor\backups" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Usuário (opcional)</Label>
                  <Input value={form.smb_username} onChange={e => setForm({ ...form, smb_username: e.target.value })} />
                </div>
                <div>
                  <Label>Senha (opcional)</Label>
                  <Input type="password" value={form.smb_password} onChange={e => setForm({ ...form, smb_password: e.target.value })} />
                </div>
              </div>
            </>
          )}

          {error && <p className="text-sm text-destructive">{error}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={handleSubmit} disabled={loading || !form.client_id || !form.display_name}>
            {loading ? "Salvando..." : editItem ? "Salvar Alterações" : "Conectar Storage"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}