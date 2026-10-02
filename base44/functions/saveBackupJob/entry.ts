import { createClientFromRequest } from 'npm:@base44/sdk@0.8.49';
import { computeNextRun, dueSlot } from '../../shared/localSchedule.ts';

const PUBLIC_FIELDS = [
  'client_id', 'asset_id', 'storage_connection_id', 'job_name', 'source_paths',
  'source_username', 'schedule', 'run_at_times', 'days_of_week', 'days_of_month',
  'encryption_enabled', 'retention_days', 'database_backup_enabled', 'database_type'
];
const SECRET_FIELDS = ['source_password', 'encryption_password', 'database_connection_string'];
const VALID_FREQUENCIES = new Set(['daily', 'weekly', 'monthly']);

const pick = (data, fields) => Object.fromEntries(
  fields.filter(key => Object.prototype.hasOwnProperty.call(data, key)).map(key => [key, data[key]])
);

function normalizeTimes(value) {
  const times = [...new Set((Array.isArray(value) ? value : []).map(String).filter(time => /^([01]\d|2[0-3]):[0-5]\d$/.test(time)))].sort();
  if (!times.length) throw new Error('Informe pelo menos um horário');
  return times;
}

function normalizeNumbers(value, min, max, label) {
  const numbers = [...new Set((Array.isArray(value) ? value : []).map(Number).filter(number => Number.isInteger(number) && number >= min && number <= max))].sort((a, b) => a - b);
  if (!numbers.length) throw new Error(`Selecione pelo menos um ${label}`);
  return numbers;
}

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);
    if (!user || user.role !== 'admin') {
      return Response.json({ success: false, error: 'Configuração restrita a administradores' }, { status: user ? 403 : 401 });
    }

    const body = await req.json().catch(() => ({}));
    const current = body.id
      ? await base44.asServiceRole.entities.BackupJob.get(body.id).catch(() => null)
      : null;
    if (body.id && !current) throw new Error('Job não encontrado');

    const incoming = body.data || {};
    const data = { ...pick(incoming, PUBLIC_FIELDS), ...pick(incoming, SECRET_FIELDS) };
    for (const field of SECRET_FIELDS) {
      if (current && (data[field] === '' || data[field] == null)) delete data[field];
    }
    // Limpar a credencial UNC somente quando o usuário também apagar o nome.
    if (current && incoming.source_username === '' && incoming.source_password === '') data.source_password = null;
    const next = { ...(current || {}), ...data };

    if (!next.client_id || !next.asset_id || !next.storage_connection_id || !String(next.job_name || '').trim()) {
      throw new Error('Cliente, máquina com agente, storage e nome são obrigatórios');
    }

    const [client, asset, storage] = await Promise.all([
      base44.asServiceRole.entities.Client.get(next.client_id).catch(() => null),
      base44.asServiceRole.entities.Asset.get(next.asset_id).catch(() => null),
      base44.asServiceRole.entities.StorageConnection.get(next.storage_connection_id).catch(() => null),
    ]);
    if (!client) throw new Error('Cliente não encontrado');
    if (!asset || asset.client_id !== next.client_id) throw new Error('Máquina não pertence ao cliente selecionado');
    if (!asset.registered_by_agent) throw new Error('Instale e conecte o Sentix Agent nesta máquina antes de criar o job');
    if (!storage || storage.client_id !== next.client_id || storage.storage_type !== 's3_compatible') {
      throw new Error('O destino deve ser um storage S3/Wasabi conectado e pertencente ao cliente');
    }

    const paths = [...new Set((Array.isArray(next.source_paths) ? next.source_paths : []).map(path => String(path).trim()).filter(Boolean))];
    if (!paths.length) throw new Error('Selecione pelo menos uma pasta local ou compartilhamento');
    for (const path of paths) {
      if (!/^[a-z]:\\/i.test(path) && !/^\\\\[^\\]+\\[^\\]+/i.test(path)) {
        throw new Error(`Caminho inválido: ${path}. Use C:\\Pasta ou \\\\servidor\\compartilhamento`);
      }
    }

    const frequency = VALID_FREQUENCIES.has(next.schedule) ? next.schedule : 'daily';
    const times = normalizeTimes(next.run_at_times);
    const weekdays = frequency === 'weekly' ? normalizeNumbers(next.days_of_week, 0, 6, 'dia da semana') : [];
    const monthDays = frequency === 'monthly' ? normalizeNumbers(next.days_of_month, 1, 31, 'dia do mês') : [];
    const retention = Number(next.retention_days);
    if (!Number.isInteger(retention) || retention < 0 || retention > 3650) {
      throw new Error('Retenção deve ser um número inteiro entre 0 e 3650 dias');
    }
    if (next.encryption_enabled !== false && !next.encryption_password) {
      throw new Error('Defina uma senha de criptografia; sem ela não será possível restaurar a cópia');
    }
    if ((next.source_username && !next.source_password) || (!next.source_username && next.source_password)) {
      throw new Error('Informe usuário e senha do compartilhamento juntos');
    }
    if (next.database_backup_enabled && (!next.database_type || !next.database_connection_string)) {
      throw new Error('Informe o tipo e a conexão do banco de dados');
    }

    if (current) {
      for (const immutable of ['client_id', 'asset_id', 'storage_connection_id']) {
        if (next[immutable] !== current[immutable]) {
          throw new Error('Crie outro job para alterar cliente, máquina ou storage e preservar o histórico existente');
        }
      }
    }

    const payload = {
      ...data,
      client_id: next.client_id,
      asset_id: next.asset_id,
      hostname: asset.hostname || '',
      storage_connection_id: next.storage_connection_id,
      job_name: String(next.job_name).trim(),
      source_paths: paths,
      schedule: frequency,
      run_at_times: times,
      days_of_week: weekdays,
      days_of_month: monthDays,
      backup_type: 'full',
      retention_policy: 'simple',
      retention_days: retention,
      next_run_at: current ? (dueSlot({...current, schedule:frequency, run_at_times:times, days_of_week:weekdays, days_of_month:monthDays}) || computeNextRun({schedule:frequency, run_at_times:times, days_of_week:weekdays, days_of_month:monthDays})) : computeNextRun({schedule:frequency, run_at_times:times, days_of_week:weekdays, days_of_month:monthDays}),
    };

    if (!next.database_backup_enabled) {
      payload.database_type = null;
      if (!current) payload.database_connection_string = null;
    }
    if (!next.source_username && !current) payload.source_password = null;

    let saved;
    if (current) {
      saved = await base44.asServiceRole.entities.BackupJob.update(current.id, payload);
    } else {
      saved = await base44.asServiceRole.entities.BackupJob.create({
        ...payload,
        status: 'active',
        last_run_status: 'never',
        total_backup_size_mb: 0,
        last_run_size_mb: 0,
        created_by: user.email || '',
      });
    }

    return Response.json({ success: true, id: saved?.id || current?.id }, { status: 200 });
  } catch (error) {
    return Response.json({ success: false, error: String(error.message || error) }, { status: 200 });
  }
}

