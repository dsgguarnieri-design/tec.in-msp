import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const uploadPath = new URL('../base44/shared/saasUpload.ts', import.meta.url);
const uploadSource = readFileSync(uploadPath, 'utf8').replace(/^import .*;\r?\n/gm, '');
const upload = await import('data:text/javascript;base64,' + Buffer.from(uploadSource).toString('base64'));

const source = {
  id: 'source-a',
  provider: 'onedrive',
  tenant_id: 'tenant.example.com',
  encryption_enabled: false
};

test('immutable object keys reuse unchanged content and version changed content', async () => {
  const logical = 'saas/onedrive/tenant.example.com/2026-09-23/user/Docs/report.docx';
  const a = await upload.immutableObjectKey(source, logical, 'drive/item', 'etag-1');
  const same = await upload.immutableObjectKey(source, logical, 'drive/item', 'etag-1');
  const changed = await upload.immutableObjectKey(source, logical, 'drive/item', 'etag-2');
  const otherSource = await upload.immutableObjectKey({...source,id:'source-b'}, logical, 'drive/item', 'etag-1');
  assert.equal(a, same);
  assert.notEqual(a, changed);
  assert.notEqual(a, otherSource);
  assert.match(a, /^saas\/onedrive\/tenant\.example\.com\/_objects\/source-a\//);
  assert.match(a, /\.docx$/);
});

test('snapshot names are unique per execution and namespaced per source', () => {
  const first = upload.snapshotManifestName(source, '2026-09-23T16:00:00.000Z', 'history-1');
  const second = upload.snapshotManifestName(source, '2026-09-23T17:00:00.000Z', 'history-2');
  assert.notEqual(first, second);
  assert.match(first, /^snapshots\/source-a\/\d+-history-1$/);
});

test('dispatcher publishes complete immutable snapshots and keeps logical paths', () => {
  const dispatch = readFileSync(new URL('../base44/functions/dispatchSaaSBackup/entry.ts', import.meta.url), 'utf8');
  assert.match(dispatch, /complete:\s*true/);
  assert.match(dispatch, /immutable:\s*true/);
  assert.match(dispatch, /logical_key:\s*objectKey/);
  assert.match(dispatch, /immutableObjectKey\(/);
  assert.match(dispatch, /removed\s*=.*ctx\.baseline/s);
});

test('restore catalog does not duplicate a snapshot with its legacy daily prefix', () => {
  const restore = readFileSync(new URL('../base44/functions/restoreSaaSBackup/entry.ts', import.meta.url), 'utf8');
  assert.match(restore, /const snapshotDays = new Set\(snapshots/);
  assert.match(restore, /\.filter\(d => !snapshotDays\.has\(d\)\)/);
});

test('retention is fail-closed and garbage-collects only unreferenced objects', () => {
  const cleanup = readFileSync(new URL('../base44/functions/cleanupOldBackups/entry.ts', import.meta.url), 'utf8');
  assert.match(cleanup, /if \(dependencyError\) \{ saas\.errors\+\+; continue; \}/);
  assert.match(cleanup, /referencedObjects\.has\(key\)/);
  assert.match(cleanup, /expiredSnapshotKeys/);
  assert.match(cleanup, /mk === newestSnapshotKey/);
});
