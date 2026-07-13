import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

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

export default function AddStorageDialog({ open, onOpenChange, clients, onCreated }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    client_id: "",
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
  });

  const isS3 = form.storage_type === "s3_compatible";
  const isManaged = form.storage_type === "tecin_managed";

  const handleSubmit = async () => {
    if (!form.client_id || !form.display_name) return;
    setLoading(true);
    setError("");
    try {
      const payload = {
        client_id: form.client_id,
        display_name: form.display_name,
        storage_type: form.storage_type,
        provider_label: isManaged ? "TEC.IN Managed" : form.provider_label,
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
      await base44.entities.StorageConnection.create(payload);
      onCreated();
      onOpenChange(false);
      setForm({ ...form, display_name: "", bucket: "", access_key_id: "", secret_access_key: "", subfolder: "" });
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
          <DialogTitle>Adicionar Storage</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label>Cliente</Label>
            <Select value={form.client_id} onValueChange={v => setForm({ ...form, client_id: v })}>
              <SelectTrigger><SelectValue placeholder="Selecione o cliente" /></SelectTrigger>
              <SelectContent>
                {clients.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Nome de Identificação</Label>
            <Input value={form.display_name} onChange={e => setForm({ ...form, display_name: e.target.value })} placeholder="Ex: Backup Wasabi - Cliente X" />
          </div>
          <div>
            <Label>Tipo de Storage</Label>
            <Select value={form.storage_type} onValueChange={v => setForm({ ...form, storage_type: v })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="s3_compatible">S3-Compatible (Wasabi, Backblaze B2, AWS)</SelectItem>
                <SelectItem value="tecin_managed">Armazenamento TEC.IN (Gerenciado)</SelectItem>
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
          {error && <p className="text-sm text-destructive">{error}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={handleSubmit} disabled={loading || !form.client_id || !form.display_name}>
            {loading ? "Conectando..." : "Conectar Storage"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}