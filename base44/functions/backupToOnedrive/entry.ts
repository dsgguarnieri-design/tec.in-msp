import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';

const ENTITIES_TO_BACKUP = [
  'Client',
  'Asset',
  'SupportTicket',
  'AssetTask',
  'AssetScreenshot',
  'AssetSession',
  'AssetActivity',
  'AssetChatMessage',
  'AssetMaintenance',
  'AlertAutomationRule',
  'MonitoringAlert',
  'TicketHistory',
  'TicketMessage',
  'ClientDocument',
  'ClientNote',
  'InvitedEmail',
];

async function fetchAll(base44, entityName) {
  const all = [];
  let skip = 0;
  const limit = 500;
  while (true) {
    const batch = await base44.asServiceRole.entities[entityName].list('-created_date', limit, skip);
    if (!batch || batch.length === 0) break;
    all.push(...batch);
    if (batch.length < limit) break;
    skip += limit;
  }
  return all;
}

Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') {
      return Response.json({ success: false, error: 'Method not allowed' }, { status: 200 });
    }

    const base44 = createClientFromRequest(req);

    // Obter token do OneDrive
    const { accessToken } = await base44.asServiceRole.connectors.getConnection('one_drive');

    // Coletar dados de todas as entidades
    const backupData: any = {
      backup_date: new Date().toISOString(),
      app: 'TEC.IN MSP - Sentix AI',
      app_id: Deno.env.get('BASE44_APP_ID') || '',
      entities: {},
    };

    let totalRecords = 0;

    for (const entityName of ENTITIES_TO_BACKUP) {
      try {
        const records = await fetchAll(base44, entityName);
        backupData.entities[entityName] = records;
        totalRecords += records.length;
      } catch (err) {
        backupData.entities[entityName] = { _backup_error: err.message };
      }
    }

    // Preparar nome do arquivo com timestamp
    const now = new Date();
    const dateStr = now.toISOString().slice(0, 10);
    const timeStr = now.toISOString().slice(11, 19).replace(/:/g, '-');
    const fileName = `backup-${dateStr}_${timeStr}.json`;
    const folderPath = '/TECIN-MSP-Backups';
    const filePath = `${folderPath}/${fileName}`;

    const jsonContent = JSON.stringify(backupData);

    // Upload para OneDrive via Microsoft Graph API
    const uploadUrl = `https://graph.microsoft.com/v1.0/me/drive/root:${filePath}:/content`;
    const uploadResponse = await fetch(uploadUrl, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: jsonContent,
    });

    if (!uploadResponse.ok) {
      const errText = await uploadResponse.text();
      return Response.json(
        { success: false, error: `Falha no upload para OneDrive: ${errText}` },
        { status: 200 }
      );
    }

    const uploadResult = await uploadResponse.json();

    return Response.json({
      success: true,
      file_name: fileName,
      file_url: uploadResult.webUrl,
      entities_backed_up: Object.keys(backupData.entities).length,
      total_records: totalRecords,
      backup_date: backupData.backup_date,
    }, { status: 200 });
  } catch (error) {
    return Response.json({ success: false, error: error.message }, { status: 200 });
  }
});
