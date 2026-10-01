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

test('agent 4.10.11 creates complete snapshots without loading uploads into memory', () => {
  const generator = read('base44/functions/generateAgentScript/entry.ts');
  assert.ok(generator.includes('const AGENT_VERSION = "4.10.11"'));
  assert.ok(generator.includes('$backupType = "full"'));
  assert.equal(generator.includes('$backupType -eq "incremental"'), false);
  assert.ok(generator.includes('Copy-BackupStream -InputStream $inputStream -OutputStream $outputStream'));
  assert.ok(generator.includes('$request.ContentLength = (Get-Item -LiteralPath $FilePath).Length'));
  assert.ok(generator.includes('$request.AllowWriteStreamBuffering = $false'));
  assert.ok(generator.includes('$request.ServicePoint.Expect100Continue = $false'));
  assert.ok(generator.includes('$request.KeepAlive = $false'));
  assert.ok(generator.includes('$attempt -le 3'));
  assert.ok(generator.includes('$httpStatus -eq 429'));
  assert.ok(generator.includes('$outputStream.Dispose()'));
  assert.ok(generator.includes('$request.Abort()'));
  assert.equal(generator.includes('ReadAllBytes($FilePath)'), false);
  assert.ok(generator.includes('Copy-BackupStream -InputStream $sourceStream -OutputStream $cryptoStream'));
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

test('agent 4.10.11 is advertised consistently for downloads, health and automatic update', () => {
  const expected = 'const LATEST_AGENT_VERSION = "4.10.11"';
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
  const taskSchema = read('base44/entities/AssetTask.jsonc');
  assert.ok(generator.includes('$files = @(Get-ChildItem -Path $targetPath -File'));
  assert.ok(generator.includes('folders = $dirs; files = $files'));
  assert.ok(taskSchema.includes('"description": "Arquivos encontrados na raiz ou pasta (browse_folders)"'));
  assert.ok(taskSchema.includes('"size_bytes"'));
  assert.ok(taskSchema.includes('"modified_at"'));
  assert.ok(browser.includes('files: updated.result?.files || []') || browser.includes('const files = updated.result?.files || []'));
  assert.ok(explorer.includes('const folderExplorerCache = new Map()'));
  assert.ok(explorer.includes('files.map(file =>'));
  assert.ok(explorer.includes('CACHE_TTL_MS'));
  assert.ok(explorer.includes('force: true'));
});

test('local backup skips junction loops and creates ZIP-compatible snapshots', () => {
  const generator = read('base44/functions/generateAgentScript/entry.ts');
  assert.ok(generator.includes('function Get-BackupSourceFiles'));
  assert.ok(generator.includes('LinkType') && generator.includes('Junction') && generator.includes('SymbolicLink'));
  assert.ok(generator.includes('Copy-BackupSource -Source $f.FullName'));
  assert.ok(generator.includes('$zipDateFloor = [datetime]"1980-01-01T00:00:00"'));
  assert.ok(generator.includes('$copied.Attributes = [System.IO.FileAttributes]::Normal'));
  assert.ok(generator.includes('function New-BackupZip'));
  assert.ok(generator.includes('$archive.CreateEntry($entryName'));
  assert.ok(generator.includes('New-BackupZip -SourceDirectory $stagingDir'));
  assert.equal(generator.includes('Compress-Archive -Path (Join-Path $stagingDir'), false);
});

test('backup history exposes the exact failure returned by the agent', () => {
  const historyPanel = read('src/components/tecin/backup/BackupHistoryPanel.jsx');
  assert.ok(historyPanel.includes('h.error_message'));
  assert.ok(historyPanel.includes('title={h.error_message}'));
});

test('local job cards expose operational data in a responsive layout', () => {
  const panel = read('src/components/tecin/backup/BackupJobPanel.jsx');
  assert.ok(panel.includes('grid grid-cols-1 xl:grid-cols-2'));
  assert.ok(panel.includes('Origens do backup'));
  assert.ok(panel.includes('Última execução'));
  assert.ok(panel.includes('Executar agora'));
});

test('local backups can be cancelled by an independent agent monitor', () => {
  const panel = read('src/components/tecin/backup/BackupJobPanel.jsx');
  const cancel = read('base44/functions/cancelBackupJob/entry.ts');
  const monitor = read('base44/functions/checkBackupCancellation/entry.ts');
  const generator = read('base44/functions/generateAgentScript/entry.ts');
  const submit = read('base44/functions/submitTaskResult/entry.ts');
  assert.ok(panel.includes('cancelBackupJob'));
  assert.ok(panel.includes('activeTasks.find'));
  assert.ok(cancel.includes("status: 'cancel_requested'"));
  assert.ok(monitor.includes("action === 'poll'"));
  assert.ok(monitor.includes("status: 'cancelled'"));
  assert.ok(generator.includes('-CancelMonitor'));
  assert.ok(generator.includes('TECIN_MSP_Backup_Cancel_Monitor'));
  assert.ok(generator.includes('Stop-Process -Id $heartbeatProcess.ProcessId'));
  assert.ok(submit.includes("task.status === 'cancel_requested'"));
});

test('local restore selects a completed version and destination folder', () => {
  const panel = read('src/components/tecin/backup/BackupJobPanel.jsx');
  const dialog = read('src/components/tecin/backup/RestoreDialog.jsx');
  const dispatcher = read('base44/functions/dispatchRestore/entry.ts');
  assert.ok(panel.includes('restoreVersions'));
  assert.ok(dialog.includes('Cópia de'));
  assert.ok(dialog.includes('createLocalRestoreTransport'));
  assert.ok(dialog.includes('visibleEntries'));
  assert.ok(dialog.includes('window.showDirectoryPicker'));
  assert.ok(dialog.includes('Destino neste computador'));
  assert.equal(dialog.includes('Caminhos relativos'), false);
  assert.equal(dialog.includes('dispatchRestore'), false);
  assert.ok(dispatcher.includes("restore_path: destination"));
});

