import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const read = relative => readFileSync(new URL(`../${relative}`, import.meta.url), 'utf8');

test('SaaS backups require an explicit source and the legacy daily workflow is gone', () => {
  const dispatcher = read('base44/functions/dispatchSaaSBackup/entry.ts');
  assert.ok(dispatcher.includes('if (!manualSourceId && !body?.continue_paused)'));
  assert.ok(dispatcher.includes('Execuções em massa sem rotina foram desativadas'));
  assert.equal(existsSync(new URL('../base44/workflows/BackupDiarioSaaS.jsonc', import.meta.url)), false);
  const continuation = read('base44/workflows/RetomarBackupsGrandes.jsonc');
  assert.ok(continuation.includes('"cron_expression": "*/5 * * * *"'));
  assert.ok(continuation.includes('a cada 5 minutos'));
});

test('Exchange avoids duplicate pre-scan and SharePoint supports granular scope', () => {
  const dispatcher = read('base44/functions/dispatchSaaSBackup/entry.ts');
  const picker = read('src/components/tecin/backup/SaasFolderPicker.jsx');
  const preScan = dispatcher.slice(dispatcher.indexOf('A pré-varredura é útil'), dispatcher.indexOf('Progresso ao vivo'));
  assert.ok(preScan.includes('if (isDriveProvider && !body?.continue_paused) {'));
  assert.equal(preScan.includes('if (isDriveProvider || isExchange) {'), false);
  assert.ok(dispatcher.includes('Escopo granular do SharePoint'));
  assert.ok(picker.includes('provider === "sharepoint"'));
});

test('new SaaS credentials resist autofill and source order persists', () => {
  const dialog = read('src/components/tecin/backup/AddSaaSSourceDialog.jsx');
  const panel = read('src/components/tecin/backup/SaaSSourcePanel.jsx');
  assert.ok(dialog.includes('autoComplete="new-password"'));
  assert.ok(dialog.includes('data-lpignore="true"'));
  assert.ok(panel.includes('sentix-saas-order'));
  assert.ok(panel.includes('draggable={layoutMode === "manual"}'));
});

test('SaaS card exposes cancel and blocks deletion while a backup is running', () => {
  const card = read('src/components/tecin/backup/SaasSourceCard.jsx');
  const panel = read('src/components/tecin/backup/SaaSSourcePanel.jsx');
  assert.ok(card.includes('onCancel'));
  assert.ok(card.includes('Cancelando…'));
  assert.ok(card.includes('disabled={isRunning || cancellationPending || busy.deleting || busy.cancelling}'));
  assert.ok(card.includes('Aguarde a confirmação do cancelamento'));
  assert.ok(panel.includes('cancelSaaSBackup'));
  assert.ok(panel.includes('Interrompa o backup em andamento'));
  assert.ok(panel.includes('Exclusão iniciada'));
  assert.ok(panel.includes('result.in_progress'));
  assert.ok(card.includes('Exclusão no Wasabi em andamento'));
  assert.ok(card.includes('animate-spin'));
});

test('SaaS routines use complete versioned snapshots with flexible schedules', () => {
  const manager = read('src/components/tecin/backup/SaasTaskManager.jsx');
  const scheduler = read('base44/functions/runSaaSTasks/entry.ts');
  const entity = read('base44/entities/SaaSBackupTask.jsonc');
  assert.equal(manager.includes('Modo de backup'), false);
  assert.equal(manager.includes('A cada 6 horas'), false);
  assert.equal(manager.includes('A cada hora'), false);
  assert.ok(manager.includes('{ value: "monthly", label: "Mensal" }'));
  assert.ok(manager.includes('run_at_times'));
  assert.ok(manager.includes('days_of_week'));
  assert.ok(manager.includes('days_of_month'));
  assert.ok(manager.includes('Adicionar horário'));
  assert.ok(manager.includes('Cada execução cria um ponto de restauração completo'));
  assert.ok(scheduler.includes("task.frequency === 'monthly'"));
  assert.ok(scheduler.includes("backup_mode: 'full'"));
  assert.ok(entity.includes('"monthly"'));
  assert.ok(entity.includes('"run_at_times"'));
});

