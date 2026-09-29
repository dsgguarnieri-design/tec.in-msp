import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = relative => readFileSync(new URL(`../${relative}`, import.meta.url), 'utf8');

test('local jobs require a registered endpoint agent and explicit source paths', () => {
  const save = read('base44/functions/saveBackupJob/entry.ts');
  const dialog = read('src/components/tecin/backup/AddBackupJobDialog.jsx');
  assert.ok(save.includes("if (!asset.registered_by_agent)"));
  assert.ok(save.includes("storage.storage_type !== 's3_compatible'"));
  assert.ok(save.includes("C:\\\\Pasta ou \\\\\\\\servidor\\\\compartilhamento"));
  assert.ok(dialog.includes('Máquina com Sentix Agent *'));
  assert.ok(dialog.includes('Explorar na máquina'));
  assert.ok(dialog.includes('O navegador nunca acessa diretamente'));
});

test('local jobs share the SaaS daily, weekly and monthly scheduling model', () => {
  const dialog = read('src/components/tecin/backup/AddBackupJobDialog.jsx');
  const dispatcher = read('base44/functions/dispatchBackupJobs/entry.ts');
  const workflow = read('base44/workflows/DespacharBackupsAgendados.jsonc');
  assert.equal(dialog.includes('A cada hora'), false);
  assert.equal(dialog.includes('A cada 6 horas'), false);
  assert.equal(dialog.includes('Incremental'), false);
  assert.ok(dialog.includes('run_at_times'));
  assert.ok(dialog.includes('days_of_week'));
  assert.ok(dialog.includes('days_of_month'));
  assert.ok(dispatcher.includes("job.schedule === 'monthly'"));
  assert.ok(dispatcher.includes("task_type: 'backup_full'"));
  assert.ok(dispatcher.includes('Sentix Agent offline ou sem comunicação recente'));
  assert.ok(workflow.includes('"cron_expression": "*/15 * * * *"'));
});

test('storage and job secrets are injected only when the agent polls', () => {
  const dispatcher = read('base44/functions/dispatchBackupJobs/entry.ts');
  const poller = read('base44/functions/pollAssetTasks/entry.ts');
  const taskPayload = dispatcher.slice(dispatcher.indexOf('entities.AssetTask.create'), dispatcher.indexOf("status: 'pending'"));
  assert.equal(taskPayload.includes('secret_access_key'), false);
  assert.equal(taskPayload.includes('encryption_password'), false);
  assert.equal(taskPayload.includes('source_password'), false);
  assert.ok(poller.includes('enrichedParams.secret_access_key'));
  assert.ok(poller.includes('enrichedParams.encryption_password'));
  assert.ok(poller.includes('enrichedParams.source_password'));
});

test('agent 4.10.2 creates complete snapshots without loading uploads into memory', () => {
  const generator = read('base44/functions/generateAgentScript/entry.ts');
  assert.ok(generator.includes('const AGENT_VERSION = "4.10.2"'));
  assert.ok(generator.includes('$backupType = "full"'));
  assert.equal(generator.includes('$backupType -eq "incremental"'), false);
  assert.ok(generator.includes('-InFile $FilePath'));
  assert.equal(generator.includes('ReadAllBytes($FilePath)'), false);
  assert.ok(generator.includes('$sourceStream.CopyTo($cryptoStream)'));
  assert.ok(generator.includes('Sem acesso ao compartilhamento'));
  assert.ok(generator.includes('$process.WaitForExit(120000)'));
  assert.ok(generator.indexOf('# Executar tarefas remotas') < generator.indexOf('Desinstalacoes podem bloquear'));
});

test('deleting a local job removes its Wasabi objects before metadata', () => {
  const deletion = read('base44/functions/deleteBackupJob/entry.ts');
  const objectDelete = deletion.indexOf('s3DeleteObject');
  const historyDelete = deletion.indexOf('BackupHistory.delete');
  const jobDelete = deletion.indexOf('BackupJob.delete');
  assert.ok(objectDelete >= 0 && objectDelete < historyDelete && historyDelete < jobDelete);
  assert.ok(deletion.includes('Aguarde o backup terminar antes de excluir o job'));
});

test('agent 4.10.2 is advertised consistently for downloads, health and automatic update', () => {
  const expected = 'const LATEST_AGENT_VERSION = "4.10.2"';
  assert.ok(read('base44/functions/checkRefreshRequest/entry.ts').includes(expected));
  assert.ok(read('base44/functions/registerAssetFromAgent/entry.ts').includes(expected));
  assert.ok(read('src/pages/intranet/Ativos.jsx').includes(expected));
  assert.ok(read('src/pages/intranet/MonitoringDashboard.jsx').includes(expected));
});

test('passive activity monitor cannot consume the automatic update offer', () => {
  const checker = read('base44/functions/checkRefreshRequest/entry.ts');
  const generator = read('base44/functions/generateAgentScript/entry.ts');
  assert.ok(checker.includes('const canInstallUpdate = update_capable !== false'));
  assert.ok(checker.includes('forceUpdate || autoUpdateNeeded'));
  assert.equal(checker.includes('autoUpdateNeeded && !leaseActive'), false);
  assert.ok(checker.includes('const pending = autoUpdateNeeded || forceUpdate ? [] : queuedUninstalls'));
  assert.ok(generator.includes('update_capable = $true'));
  assert.ok(generator.includes('update_capable = $false'));
  assert.ok(generator.includes('agent_version = $AGENT_VERSION'));
  assert.ok(generator.includes('payload_sha256: agent_version ? payloadSha256 : null'));
});

test('local folder explorer lists root files and reuses cached paths', () => {
  const generator = read('base44/functions/generateAgentScript/entry.ts');
  const browser = read('base44/functions/browseAssetFolders/entry.ts');
  const explorer = read('src/components/tecin/backup/FolderExplorer.jsx');
  assert.ok(generator.includes('$files = @(Get-ChildItem -Path $targetPath -File'));
  assert.ok(generator.includes('folders = $dirs; files = $files'));
  assert.ok(browser.includes('files: updated.result?.files || []') || browser.includes('const files = updated.result?.files || []'));
  assert.ok(explorer.includes('const folderExplorerCache = new Map()'));
  assert.ok(explorer.includes('files.map(file =>'));
  assert.ok(explorer.includes('CACHE_TTL_MS'));
  assert.ok(explorer.includes('force: true'));
});

test('local job cards expose operational data in a responsive layout', () => {
  const panel = read('src/components/tecin/backup/BackupJobPanel.jsx');
  assert.ok(panel.includes('grid grid-cols-1 xl:grid-cols-2'));
  assert.ok(panel.includes('Origens do backup'));
  assert.ok(panel.includes('Última execução'));
  assert.ok(panel.includes('Executar agora'));
});

