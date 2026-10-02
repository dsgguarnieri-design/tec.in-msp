import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = relative => readFileSync(new URL(`../${relative}`, import.meta.url), 'utf8');

test('S3 requests use the redirect mode supported by the Base44 edge runtime', () => {
  const source = read('base44/shared/s3Crypto.ts');
  assert.doesNotMatch(source, /redirect\s*:\s*['"]error['"]/);
  assert.match(source, /redirect\s*:\s*['"]manual['"]/);
});

test('verification resolves deduplicated physical objects through the latest manifest', () => {
  const source = read('base44/functions/verifySaaSBackup/entry.ts');
  assert.match(source, /loadManifest\(storage, source, 'manifest-latest'\)/);
  assert.match(source, /inspectStoredRangeSample/);
  assert.doesNotMatch(source, /Nenhum arquivo elegível para amostra de até 16 MB/);
});

test('ransomware scan never reports clean when no file was analyzed', () => {
  const source = read('base44/functions/detectRansomware/entry.ts');
  assert.match(source, /if \(analyzedFiles === 0\)/);
  assert.match(source, /last_ransomware_status: 'failed'/);
  assert.match(source, /loadManifest\(storage, source, 'manifest-latest'\)/);
});

test('manual backups are idempotent and empty snapshots are not published', () => {
  const source = read('base44/functions/dispatchSaaSBackup/entry.ts');
  assert.match(source, /recentRunning/);
  assert.match(source, /snapshotFileCount > 0/);
  assert.match(source, /backupResult\.enumeration_complete !== false/);
  assert.match(source, /snapshot-index/);
});

test('restore list filters empty or incomplete snapshots', () => {
  const source = read('base44/functions/restoreSaaSBackup/entry.ts');
  assert.match(source, /p\?\.complete && Number\(p\.file_count \|\| 0\) > 0/);
  assert.match(source, /Object\.keys\(manifest\.files \|\| \{\}\)\.length === 0/);
});

test('SharePoint backup cannot report success after partial enumeration', () => {
  const source = read('base44/functions/dispatchSaaSBackup/entry.ts');
  assert.ok(source.includes('Enumeração incompleta: nem todo o conteúdo selecionado foi percorrido'));
  assert.ok(source.includes('ctx.enumerationComplete = false'));
  assert.ok(source.includes('if (ctx.limitReached) ctx.timedOut = true'));
  assert.ok(source.includes('enumeration_complete: ctx.enumerationComplete !== false'));
  assert.ok(source.includes('Biblioteca SharePoint'));
  assert.ok(source.includes('Site SharePoint'));
});

test('drive continuation reuses unchanged objects before filling the upload queue', () => {
  const source = read('base44/functions/dispatchSaaSBackup/entry.ts');
  assert.ok(source.includes('function reuseUnchangedDriveItem'));
  assert.ok(source.includes('if (reuseUnchangedDriveItem(ctx, driveId, item, objectKey)) continue;'));
  assert.ok(source.includes('ctx.cancelled || ctx.timedOut || ctx.limitReached || !delta.deltaLink'));
});

test('Graph pagination refuses a silently truncated collection', () => {
  const source = read('base44/shared/m365Graph.ts');
  assert.ok(source.includes('if (next) {'));
  assert.ok(source.includes('resultado parcial rejeitado'));
});

test('manifest publication fails loudly when primary or DR storage rejects it', () => {
  const source = read('base44/shared/saasUpload.ts');
  assert.ok(source.includes('if (!ok) throw new Error'));
  assert.ok(source.includes('if (!secondaryOk) throw new Error'));
  assert.ok(source.includes('Falha ao gravar manifesto'));
});

test('Exchange logical paths append every mail folder exactly once', () => {
  const source = read('base44/functions/dispatchSaaSBackup/entry.ts');
  assert.ok(source.includes("const currentFolderPrefix = folderId === 'root'"));
  assert.ok(source.includes('const logicalKey = `${currentFolderPrefix}/${fileName}.gz`;'));
  assert.doesNotMatch(source, /objectKeyPrefix}\/\$\{safeSegment\(folderName\)}/);
});

test('Exchange stores messages only in their physical owner folder', () => {
  const source = read('base44/functions/dispatchSaaSBackup/entry.ts');
  const graph = read('base44/shared/m365Graph.ts');
  assert.ok(source.includes('OUTLOOK_IMMUTABLE_HEADERS'));
  assert.ok(source.includes('$select=id,subject,receivedDateTime,parentFolderId,internetMessageId'));
  assert.ok(source.includes("String(msg.parentFolderId || '') === String(folderId)"));
  assert.ok(source.includes("folderId !== 'root'"));
  assert.ok(source.includes("includes('mailsearchfolder')"));
  assert.ok(source.includes('folder_id: folderId'));
  assert.ok(graph.includes('extraHeaders = {}'));
  assert.ok(graph.includes('...extraHeaders'));
});

test('Exchange fully enumerates large mail folders and never hides listing failures', () => {
  const source = read('base44/functions/dispatchSaaSBackup/entry.ts');
  const graph = read('base44/shared/m365Graph.ts');
  assert.ok(source.includes('const batch = await graphGetBatch(accessToken, batchStart, 10, OUTLOOK_IMMUTABLE_HEADERS)'));
  assert.ok(source.includes('ctx.mailState.cursors[folderStateKey] = nextMailCursor'));
  assert.ok(source.includes('ctx.mailState.messages_done[folderStateKey] = true'));
  assert.ok(graph.includes('export async function graphGetBatch'));
  assert.ok(graph.includes('return { items, nextLink: next, pages }'));
  assert.ok(source.includes('/mailFolders/inbox?$select=id,displayName,parentFolderId,childFolderCount,totalItemCount'));
  assert.ok(source.includes('ctx.visitedMailFolders = ctx.visitedMailFolders || new Set()'));
  assert.ok(source.includes('if (ctx.visitedMailFolders.has(folderStateKey)) return'));
  assert.ok(source.includes('ctx.enumerationComplete = false'));
  assert.ok(source.includes('Mensagens da pasta ${folderId} não enumeradas'));
  assert.ok(source.includes('!ctx.mailStateStarted && !ctx.scanOnly'));
  assert.ok(source.includes('mail_state: ctx.mailState'));
  assert.doesNotMatch(source, /catch \(e\) \{\s*messages = \[\];\s*\}/);
});

test('Exchange honors Graph throttling and pauses for automatic continuation', () => {
  const source = read('base44/functions/dispatchSaaSBackup/entry.ts');
  assert.ok(source.includes('async function fetchMailMimeWithRetry'));
  assert.ok(source.includes("lastResponse.headers.get('Retry-After')"));
  assert.match(source, /const MAIL_PARALLEL_UPLOADS = 6/);
  assert.ok(source.includes('drainCopyQueue(base44, source, ctx, deadline, MAIL_PARALLEL_UPLOADS)'));
  assert.ok(source.includes('ctx.mailThrottleUntil'));
  assert.match(source, /Retry-After compartilhado/);
  assert.doesNotMatch(source, /for \(let attempt = 0; attempt < 3; attempt\+\+\)/);
});

test('drive continuation spends its budget copying instead of rescanning', () => {
  const source = read('base44/functions/dispatchSaaSBackup/entry.ts');
  assert.ok(source.includes('Enumeracao unica: delta/walk'));
  assert.ok(source.includes('backupResult.enumeration_complete === false && !backupResult.timed_out'));
  assert.ok(source.includes('Execução pausada por limite de tempo'));
});

test('automatic continuation closes orphan running histories after the platform limit', () => {
  const source = read('base44/functions/dispatchSaaSBackup/entry.ts');
  assert.match(source, /const ACTIVE_RUN_WINDOW_MS = 6 \* 60 \* 1000/);
  assert.ok(source.includes('const staleRuns = (recentRunning || []).filter'));
  assert.ok(source.includes("status: 'partial'"));
  assert.ok(source.includes('Execução interrompida pelo limite da plataforma'));
  assert.doesNotMatch(source, /Date\.now\(\) - 15 \* 60 \* 1000/);
});

test('manifest-backed backup cannot report success without a restore point', () => {
  const source = read('base44/functions/dispatchSaaSBackup/entry.ts');
  assert.ok(source.includes('saveManifestNow && !snapshotId'));
  assert.ok(source.includes('O backup foi gravado, mas o ponto de restauração não foi publicado'));
  assert.ok(source.includes("console.log('[snapshot] publicado:'"));
});

test('restore recovers orphan snapshots and trusts the completed catalog', () => {
  const source = read('base44/functions/restoreSaaSBackup/entry.ts');
  assert.ok(source.includes('const orphanIds = snapshotIds.filter'));
  assert.ok(source.includes('const indexedIds = new Set()'));
  assert.doesNotMatch(source, /availableIds\.has\(p\.id\)/);
});

test('restore exposes the latest manifest when a legacy backup has no snapshot catalog', () => {
  const source = read('base44/functions/restoreSaaSBackup/entry.ts');
  assert.ok(source.includes("const LATEST_MANIFEST_COPY_ID = '__manifest_latest__'"));
  assert.ok(source.includes("const latest = await loadManifest(storage, source, 'manifest-latest')"));
  assert.ok(source.includes('if (dates.length === 0)'));
  assert.ok(source.includes('const snapshotName = isLatestFallback'));
  assert.ok(source.includes("? 'manifest-latest'"));
  assert.ok(source.includes('Object.keys(snapshot.files).length > 0'));
});

test('restore browser lists only files directly inside the selected folder', () => {
  const source = read('src/components/tecin/backup/SaasRestoreBrowser.jsx');
  assert.ok(source.includes('return [...currentNode.files].sort(byDateDesc);'));
  assert.doesNotMatch(source, /currentNode\.files\.length === 0[\s\S]*walk\(currentNode/);
  assert.ok(source.includes('const eligible = descendantFiles(node)'));
});

test('running SaaS backups can be cancelled cooperatively without publishing a snapshot', () => {
  const dispatcher = read('base44/functions/dispatchSaaSBackup/entry.ts');
  const cancel = read('base44/functions/cancelSaaSBackup/entry.ts');
  const upload = read('base44/shared/saasUpload.ts');
  assert.ok(dispatcher.includes('async function checkCancellation'));
  assert.ok(dispatcher.includes('!backupResult.cancelled'));
  assert.ok(dispatcher.includes("last_backup_status: backupResult.cancelled ? 'cancelled'"));
  assert.ok(dispatcher.includes('cancel_confirmed_at: completedAt.toISOString()'));
  assert.ok(cancel.includes("action: 'saas_backup_cancelled'"));
  assert.ok(cancel.includes('s3MultipartAbort'));
  assert.ok(upload.includes('return { cancelled: true }'));
});

test('source deletion removes Wasabi and DR data before deleting metadata', () => {
  const remove = read('base44/functions/deleteSaaSSource/entry.ts');
  const s3 = read('base44/shared/s3Crypto.ts');
  const panel = read('src/components/tecin/backup/SaaSSourcePanel.jsx');
  assert.ok(remove.includes('delete_storage_data !== true'));
  assert.ok(remove.includes('deletePrefixBatch(primary, rootPrefix)'));
  assert.ok(remove.includes('deletePrefixBatch(secondary, rootPrefix)'));
  assert.ok(remove.indexOf('deletePrefixBatch(primary, rootPrefix)') < remove.indexOf('entities.SaaSSource.delete(source.id)'));
  assert.ok(remove.includes('in_progress: true'));
  assert.ok(remove.includes('DELETE_BATCH_SIZE'));
  assert.ok(remove.includes("deletion_status: 'deleting'"));
  assert.ok(remove.includes('a fonte foi preservada'));
  assert.ok(remove.includes('cancellationMayStillBeRunning'));
  assert.ok(remove.includes('Cancelamento ainda sendo finalizado'));
  assert.ok(s3.includes('export async function s3ListObjectVersions'));
  assert.ok(s3.includes('versionId='));
  assert.ok(s3.includes('await resp.text()'));
  assert.ok(panel.includes('for (let round = 0; round < 250; round++)'));
  assert.ok(panel.includes('delete_storage_data: true'));
  assert.ok(panel.includes('TODOS os backups do Wasabi'));
});

test('backup UI coalesces realtime refreshes and keeps loaded data on transient failures', () => {
  const page = read('src/pages/intranet/BackupService.jsx');
  const list = read('base44/functions/listBackupData/entry.ts');
  const panel = read('src/components/tecin/backup/SaaSSourcePanel.jsx');
  assert.match(page, /scheduleDataRefresh/);
  assert.match(page, /hasLoadedDataRef\.current/);
  assert.match(page, /loadPromiseRef\.current/);
  assert.match(page, /rate limit\|too many requests\|429/);
  assert.match(page, /section: activeTab/);
  assert.doesNotMatch(page, /subscribe\(\(\) => loadData\(\)\)/);
  assert.match(list, /withRateLimitRetry/);
  assert.match(list, /section === 'saas'/);
  assert.doesNotMatch(list, /AssetTask\.list/);
  assert.match(panel, /scheduleLiveRefresh/);
  assert.doesNotMatch(panel, /subscribe\(\(\) => \{ load(?:Transfers|Running)\(\); \}\)/);
});

