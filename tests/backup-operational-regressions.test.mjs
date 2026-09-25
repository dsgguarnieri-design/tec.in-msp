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

test('backup UI coalesces realtime refreshes and keeps loaded data on transient failures', () => {
  const page = read('src/pages/intranet/BackupService.jsx');
  const panel = read('src/components/tecin/backup/SaaSSourcePanel.jsx');
  assert.match(page, /scheduleDataRefresh/);
  assert.match(page, /hasLoadedDataRef\.current/);
  assert.doesNotMatch(page, /subscribe\(\(\) => loadData\(\)\)/);
  assert.match(panel, /scheduleLiveRefresh/);
  assert.doesNotMatch(panel, /subscribe\(\(\) => \{ load(?:Transfers|Running)\(\); \}\)/);
});

