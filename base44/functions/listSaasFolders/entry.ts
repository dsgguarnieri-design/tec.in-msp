import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';
import { secrets } from 'base44:runtime';
import { getM365Token, graphGetAll, graphFetch } from "../../shared/m365Graph.ts";

export default async function(req: Request): Promise<Response> {
  try {
    if (req.method !== 'POST') {
      return Response.json({ success: false, error: 'Method not allowed' }, { status: 200 });
    }

    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);
    if (!user) {
      return Response.json({ success: false, error: 'Nao autorizado' }, { status: 200 });
    }
    if (user.role !== 'admin') {
      return Response.json({ success: false, error: 'Apenas administradores podem navegar as pastas do tenant' }, { status: 200 });
    }

    const body = await req.json().catch(() => ({}));
    const tenantId = String(body?.tenant_id || '').trim();
    if (!tenantId) {
      return Response.json({ success: false, error: 'Tenant ID obrigatorio' }, { status: 200 });
    }

    const clientId = secrets.get('M365_CLIENT_ID');
    const clientSecret = secrets.get('M365_CLIENT_SECRET');
    if (!clientId || !clientSecret) {
      return Response.json({ success: false, error: 'M365 nao configurado. Configure M365_CLIENT_ID e M365_CLIENT_SECRET.' }, { status: 200 });
    }

    const token = await getM365Token(tenantId, clientId, clientSecret);

    // Modo 1: sem user_id -> lista os usuarios do tenant
    if (!body?.user_id) {
      const users = await graphGetAll(token,
        '/users?$select=id,displayName,mail,userPrincipalName&$top=100', 10);
      return Response.json({
        success: true,
        users: users.slice(0, 200).map(u => ({
          id: u.id,
          name: u.displayName || '',
          email: u.mail || u.userPrincipalName || '',
        }))
      }, { status: 200 });
    }

    // Modo 2: com user_id -> lista as pastas (root ou subpasta) do OneDrive
    const userId = String(body.user_id);
    const folderId = body?.folder_id || null;

    const drive = await graphFetch(token,
      `https://graph.microsoft.com/v1.0/users/${userId}/drive?$select=id`);
    const driveId = drive?.id;
    if (!driveId) {
      return Response.json({ success: false, error: 'Drive do usuario nao encontrado' }, { status: 200 });
    }

    const childrenUrl = folderId
      ? `https://graph.microsoft.com/v1.0/drives/${driveId}/items/${folderId}/children?$select=id,name,size,folder,file&$top=200`
      : `https://graph.microsoft.com/v1.0/drives/${driveId}/root/children?$select=id,name,size,folder,file&$top=200`;
    const children = await graphGetAll(token, childrenUrl, 10);

    const folders = children
      .filter(c => c.folder)
      .map(c => ({
        id: c.id,
        name: c.name || 'sem_nome',
        child_count: c.folder?.childCount || 0,
      }));

    const files = children
      .filter(c => c.file)
      .map(c => ({
        id: c.id,
        name: c.name || 'sem_nome',
        size: c.size || 0,
      }));

    return Response.json({ success: true, folders, files }, { status: 200 });
  } catch (error) {
    return Response.json({ success: false, error: error.message }, { status: 200 });
  }
}