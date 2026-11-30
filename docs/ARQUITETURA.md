# TEC.IN — Mapa de arquitetura e referências

> Documento de referência para quem (pessoa ou agente de IA) for trabalhar nos projetos TEC.IN.
> Levantado em 30/11/2026 a partir do commit `b6b42f2` deste repositório e do estado dos apps no Base44.
> Atualize este arquivo quando a arquitetura mudar.

## 1. Visão geral dos projetos

| Projeto | Onde vive | App ID Base44 | Repositório GitHub |
|---|---|---|---|
| **TEC.IN MSP** (site + plataforma **Sentix**) | Base44 + GitHub | `6a4bce411a4d574894ff6f46` | `dsgguarnieri-design/tec.in-msp` (este) |
| **TEC.IN Internacional** (site PY / Brasil–Paraguai) | Somente Base44 | `6ac0eaad8a685ef77a17893b` | — (não existe) |

### Sincronização GitHub ↔ Base44 (TEC.IN MSP)

- Os commits do Builder aparecem aqui como `base44-builder[bot]`; o que for enviado para a `main` também é refletido no Base44 Builder (ver `README.md`).
- Em 30/11/2026 a versão do app no Base44 era exatamente a `HEAD` da `main` (`b6b42f2`).
- **Nunca editar pelos dois lados ao mesmo tempo** (Builder com status `processing` + push/edição direta): ambos escrevem na mesma árvore.
- **Política de publicação (`AGENTS.md`): o dono publica manualmente no Base44.** Agentes não devem fazer deploy; finalizar com alterações verificadas e um checkpoint.

## 2. TEC.IN MSP — Stack

- React 18 + Vite, Tailwind + shadcn/ui (`src/components/ui`), React Router (`BrowserRouter`), TanStack Query, Framer Motion.
- SDK `@base44/sdk` (cliente em `src/api/base44Client.js`), plugin `@base44/vite-plugin`.
- Backend: Base44 backend functions em Deno/TypeScript (`base44/functions/<nome>/entry.ts`).
- Comandos: `npm run dev`, `npm run build`, `npm run lint`, `npm run typecheck`; ambiente completo com `base44 dev`.
- Testes: `tests/*.test.mjs` (Node test runner), majoritariamente sobre backup.

## 3. Frontend

Rotas definidas em `src/App.jsx` (páginas carregadas com `lazy`, exceto a landing).

### 3.1 Site público (`src/pages/`)
`/` (LandingV2), `/sentix-ia`, `/cloud`, `/backup`, `/acessibilidade`, `/ti-verde`, `/assinatura-email`, `/sobre`, `/contato`, `/artigos`, `/artigos/:slug` (conteúdo em `src/lib/articles.js`), `/guia-usuario`, `/guia-gestor`.

Autenticação própria: `/login`, `/register`, `/forgot-password`, `/reset-password`, `/oauth-callback`, MFA (`src/components/Mfa*`, `src/lib/authMfa*.js`).

### 3.2 Intranet (`/intranet/*`, layout `src/components/tecin/IntranetLayout.jsx`)
Cada rota é protegida por `ProtectedRoute` + `RequirePermission`:

| Rota | Página | Permissão |
|---|---|---|
| `/intranet` | IntranetDashboard | `dashboard.read` |
| `/intranet/ativos` | Ativos | `assets.read` |
| `/intranet/monitoramento` | MonitoringDashboard | `monitoring.read` |
| `/intranet/backup` | BackupService | `backup.read` |
| `/intranet/seguranca` | Seguranca | `security.read` |
| `/intranet/divulgacao` | Divulgacao | `divulgacao.read` |
| `/intranet/empresas` | Empresas | `clients.read` |
| `/intranet/clientes/:id` | ClientDetail | (controle interno) |
| `/intranet/compartilhar` | ShareManager | `clients.write` ou `users.write` |
| `/intranet/usuarios` | UserManagement | `users.read` |
| `/intranet/assistente` | AgentChat | `agent.use` |
| `/intranet/cofre` | MeuCofre | `vault.read` |
| `/intranet/agenda` | Agenda | `agenda.read` |
| `/intranet/patrimonio` | Patrimonio | `patrimonio.read` |
| `/intranet/sustentabilidade` | SustainabilityDashboard | `sustainability.read` |

### 3.3 Mobile (`/m/*`, layout `src/components/mobile/MobileLayout`)
Espelha a intranet: `/m`, `/m/ativos`, `/m/clientes/:id`, `/m/fila`, `/m/monitoramento`, `/m/seguranca`, `/m/backup`, `/m/assistente`, `/m/compartilhar`, `/m/usuarios`, `/m/cofre`, `/m/empresas`, `/m/agenda`, `/m/patrimonio`, `/m/sustentabilidade`.

### 3.4 Organização de código
- `src/components/tecin/` — componentes de negócio (chamados, cofre, ativos, dashboard, landing). Subpastas: `backup/`, `monitoring/`, `patrimonio/`, `agenda/`, `cloud/`, `tutorial/`.
- `src/contexts/` — `AccessibilityContext` (alto contraste, zoom, movimento reduzido) e `DemoModeContext` (modo demonstração).
- `src/hooks/` — `usePermission`, `useIdleTimeout`, `useSessionTimeoutChecker`, `useTicketNotifications`, etc.
- `src/utils/` — SLA de chamados (`ticketSla.js`), acesso a chamados (`ticketAccess.js`), criptografia do cofre (`vaultCrypto.js`), exportações PDF/CSV, filtro de produção x demo (`prodFilter.js`), etiquetas de patrimônio.
- `src/lib/marketingConsent.js` — consentimento de cookies/marketing (LGPD).

## 4. Permissões e perfis

Fonte única: **`base44/shared/permissions.ts`** (reexportado pelo front em `src/utils/permissions.js`).

- Perfis (`User.role`): `admin`, `gestor`, `tecnico`, `user`.
- `admin` = acesso total, imune a overrides.
- Demais perfis: padrão em `ROLE_DEFAULTS` + overrides por usuário em `User.permissions` (chave → true/false).
- `User.panel_access_blocked` impede acesso à intranet; há bloqueio por horário (`checkUserBlockSchedule`).

| Perfil | Permissões padrão |
|---|---|
| gestor | dashboard, tickets r/w, vault r/w, patrimonio r/w, sustainability.read |
| tecnico | dashboard, assets.read, monitoring.read, security.read, tickets r/w, vault r/w, documents.read, patrimonio.read |
| user | dashboard, tickets r/w, vault r/w, documents.read |

Visibilidade por empresa: `Client.shared_with` (lista de e-mails) é usada nas regras RLS. Entidades filhas (documentos, notas, chamados, mensagens) também carregam `shared_with`.

## 5. Backend Base44 (`base44/`)

### 5.1 Entidades (39, `base44/entities/`)
Todas com RLS, exceto `User`.

- **Clientes e parceiros:** `Client` (contrato `contrato|avulsa|ambos`, `sla_hours`, prefixo de patrimônio, `shared_with`, `is_demo`), `ClientDocument`, `ClientNote`, `Partner` (white-label: cores, subdomínio, cota de storage), `InvitedEmail`.
- **Chamados:** `SupportTicket` (número, categoria, prioridade, status, técnico, fila, cronômetro `timer_*`, lembretes de fechamento), `TicketMessage` (mensagens internas ou públicas), `TicketHistory`.
- **Ativos e agente:** `Asset` (76 campos: hardware, performance, status, versão do agente…), `AssetActivity`, `AssetSession`, `AssetScreenshot`, `AssetMaintenance`, `AssetTask` (fila de tarefas para o agente), `AgentDevice`, `AgentEnrollmentToken`, `AgentRelease`, `AgentUpdateEvent`.
- **Monitoramento e patches:** `MonitoringAlert`, `AlertAutomationRule`, `PatchPolicy`.
- **Backup:** `BackupJob` (backup local via agente), `BackupHistory`, `StorageConnection` (S3/compatível, SMB, local, nuvem), `SaaSSource` (M365: OneDrive, SharePoint, Exchange, Teams), `SaaSBackupTask`, `SaaSLargeTransfer` (upload multipart retomável).
- **Cofre:** `CredentialVault`, `VaultAccess` (hash de senha mestre por usuário).
- **Agenda:** `AgendaBoard`, `AgendaColumn`, `AgendaCard`, `AgendaActivity`, `AgendaHoliday`, `CalendarConnection`, `CalendarCredential`.
- **Outros:** `PatrimonioItem`, `AuditLog`, `User`.

Registros de demonstração são marcados com `is_demo` (gerenciados por `manageDemoData`) e filtrados da produção.

### 5.2 Backend functions (86, `base44/functions/`)
Principais grupos:

- **Agente Windows:** `generateAgentScript` (gera o instalador/agente PowerShell, ~2.900 linhas, constante `AGENT_VERSION`), `registerAssetFromAgent`, `pollAssetTasks`, `submitTaskResult`, `submitAssetActivity`, `executeCmd`, `powerCommand`, `browseAssetFolders`, `agentUpdater`, `manageAgentUpdates`, `confirmAgentRemoval`, `getAgentConversation`, `listAgentConversations`, `getAssetRemoteCredential`.
- **Backup local:** `saveBackupJob`, `dispatchBackupJobs`, `cancelBackupJob`, `deleteBackupJob`, `reportLocalBackupProgress`, `restoreLocalBackup`, `dispatchRestore`, `verifyBackupIntegrity`, `cleanupOldBackups`, `checkBackupSla`, `getBackupSlaReport`, `detectRansomware`, `testDisasterRecovery`, `publicBackupApi`.
- **Backup SaaS (M365):** `m365AdminConsent`, `dispatchSaaSBackup` (~1.800 linhas, com retomada de arquivos grandes), `runSaaSTasks`, `restoreSaaSBackup`, `verifySaaSBackup`, `cancelSaaSBackup`, `deleteSaaSSource`, `listSaasFolders`, `backupToOnedrive`, `onedriveOAuth`.
- **Storage:** `saveBackupConfiguration`, `refreshStorageUsage`, `checkStorageHealth`, `listBackupData`.
- **Chamados:** `sendSupportTicket`, `updateTicketStatus`, `updateTicketTimer`, `sendTicketMessage`, `sendTicketEmail`, `sendTicketClosureReminders`, `closeTicketByNumber`, `listUserTickets`, `repairTicketAccess`.
- **Usuários e acesso:** `listUsers`, `updateUser`, `deleteUser`, `sendInviteEmail`, `applyInvitedRole`, `checkInviteEligibility`, `checkUserAccess`, `checkUserBlockSchedule`, `verifyUserEmail`, `searchClientByName`.
- **Cofre:** `manageVaultCredential`, `manageVaultPassword`, `logVaultView`.
- **Segurança e monitoramento:** `bitdefenderApi`, `generateKasperskySetupScript`, `evaluateMonitoringAlerts`, `listMonitoringData`, `cleanupTelemetry`, `dispatchPatchPolicies`.
- **Agenda e calendários:** `agendaBoard`, `processAgendaRecurrence`, `calendarHub`, `outlookCalendar`.
- **Diversos:** `managePatrimonio`, `listSustainabilityData`, `listAccessibleAssets`, `updateClientLogo`, `manageDemoData`, e-mails (`sendQuoteEmail`, `sendNoteEmail`, `sendFeedbackEmail`, `sendUploadEmail`, `sendAnnouncementEmail`).

Código compartilhado em `base44/shared/`: `permissions.ts`, `m365Graph.ts`, `s3Crypto.ts`, `saasUpload.ts`, `saasRestoreChunks.ts`, `localSnapshots.ts`, `localSchedule.ts`, `localZipRanges.ts`, `storageUsage.ts`, `agendaReads.ts`, `backupSample.ts`.

### 5.3 Segredos (variáveis de ambiente do Base44, nunca no código)
`AGENT_SHARED_SECRET`, `BACKUP_API_KEY`, `VAULT_ENCRYPTION_KEY`, `RESEND_API_KEY`, `M365_CLIENT_ID/SECRET/REDIRECT_URL`, `ONEDRIVE_CLIENT_ID/SECRET`, `OUTLOOK_CALENDAR_CLIENT_ID/SECRET`, `GOOGLE_CALENDAR_CLIENT_ID/SECRET`, `TICKET_RATING_NOTIFICATION_EMAIL`.

> Este repositório é **público**: nunca commitar segredos, `.env.local` ou dados de clientes.

### 5.4 Workflows agendados (`base44/workflows/`, fuso America/Sao_Paulo)

| Workflow | Cron | Function |
|---|---|---|
| Despachar Backups Locais Agendados | `*/5 * * * *` | dispatchBackupJobs |
| Avaliar Alertas de Monitoramento | `*/5 * * * *` | evaluateMonitoringAlerts |
| Atualizar Uso dos Storages | `*/5 * * * *` | refreshStorageUsage |
| Retomar Backups de Arquivos Grandes | `*/5 * * * *` | dispatchSaaSBackup |
| Rotinas de Backup SaaS | `*/15 * * * *` | runSaaSTasks |
| Despachar Políticas de Patches | `*/15 * * * *` | dispatchPatchPolicies |
| Processar Recorrência da Agenda | `*/15 * * * *` | processAgendaRecurrence |
| Verificar SLA de Backups | `0 * * * *` | checkBackupSla |
| Lembrar Fechamento de Chamados | `0 * * * *` | sendTicketClosureReminders |
| Backup Diário para OneDrive | `0 3 * * *` | backupToOnedrive |
| Verificar Integridade de Backups | `0 3 * * *` | verifyBackupIntegrity |
| Limpeza de Backups Antigos | `0 4 * * *` | cleanupOldBackups |
| Verificação Semanal de Integridade SaaS | `30 3 * * 0` | verifySaaSBackup |
| Scan Anti-Ransomware Semanal | `0 4 * * 0` | detectRansomware |
| Health Check de Storage | `0 6 * * 1` | checkStorageHealth |
| Teste de Disaster Recovery Mensal | `0 6 1 * *` | testDisasterRecovery |

### 5.5 Agentes de IA (`base44/agents/`)
- **support_agent** — atendimento via WhatsApp com menu (abrir, fechar e consultar chamados). Regra nº 1: validar o e-mail com `verifyUserEmail` antes de tudo (sem expor dados, proteção contra enumeração). Ferramentas: `verifyUserEmail`, `searchClientByName`, `sendSupportTicket`, `closeTicketByNumber`, `listUserTickets`.
- **notification_agent** — repassa ao WhatsApp do administrador, sem alterar o texto, os alertas de novos chamados.

### 5.6 Conectores
- `one_drive` (escopos `Files.ReadWrite`, `Files.ReadWrite.All`, `User.Read`, `offline_access`).

## 6. Sentix Agent (Windows)

### 6.1 Agente atual — PowerShell (v4.x)
- Gerado dinamicamente por `generateAgentScript` (empacota o instalador em ZIP). A versão fica na constante `AGENT_VERSION` (4.10.11 em 30/11/2026).
- Ciclo: o agente se registra (`registerAssetFromAgent`), consulta tarefas (`pollAssetTasks`), executa e devolve o resultado (`submitTaskResult`). Também envia telemetria e atividade (`submitAssetActivity`).
- Tipos de tarefa (`AssetTask.task_type`): `execute_cmd`, `power_command`, `browse_folders`, `backup_full`, `backup_incremental`, `backup_baremetal`, `backup_restore`, `backup_verify`, `install`, `update`/`update_release`, despacho de políticas de patch.
- Tarefas de backup têm timeout de 24 h; as demais, 15 min.

### 6.2 Próxima geração — `agent-v5/` (C# / .NET Framework)
- `Sentix.Bootstrap` (instalador) e `Sentix.Updater` (atualizador independente).
- Enrollment com token por empresa (`AgentEnrollmentToken`), trocado por uma credencial exclusiva da máquina (`AgentDevice`).
- Pacote validado por tamanho, SHA-256 e assinatura Authenticode; instalação em pasta por versão com rollback; backoff de 5 min a 12 h; rollout por canal e percentual com pausa automática por limite de falhas (`AgentRelease`, `AgentUpdateEvent`).
- Scripts: `build.ps1`, `sign-binaries.ps1`, `package-agent-release.ps1`. Roteiro de migração em `agent-v5/MIGRATION.md`.
- **Pendência:** obter certificado de Code Signing da TEC.IN MSP antes de instalar em clientes.

## 7. TEC.IN Internacional (somente Base44)

- Site institucional sem backend próprio (só a entidade `User` padrão), público sem login.
- Foco: Paraguai e operações Brasil–Paraguai. Idiomas `es-PY` e `pt-BR`.
- Rotas: `/`, `/es`, `/pt`, `/es/brasil-paraguay`, `/pt/brasil-paraguai` e páginas de solução (`/es/soluciones/<slug>`, `/pt/solucoes/<slug>`), todas renderizadas por `src/pages/International.jsx`.
- Textos em `src/lib/international-copy.js`; soluções em `src/lib/international-solutions.js`; acessibilidade em `src/components/InternationalAccessibility.jsx`.
- Contato: o CTA gera um `mailto:` para o e-mail comercial definido em `international-copy.js`.
- Estado em 30/11/2026:
  - Publicado em 03/10/2026 (commit `9dd63dd`). Existe um commit automático posterior do Base44 (`8a2fd11`) ainda não publicado.
  - O status "error" no Base44 é antigo: a primeira mensagem ao Builder (03/10) foi recusada por limite de mensagens do plano. O código foi montado por edição direta e o build passa.
  - Login com Google habilitado; MFA desligado.

## 8. Pontos de atenção conhecidos (30/11/2026)

1. **Status de ativos desatualizado:** há ativos com status `online` cujo `last_seen_at` tem semanas ou meses. Verificar se algum processo marca offline/stale.
2. **Versões de agente misturadas** nos ativos reais (4.9.9.2 e 4.10.11).
3. **Acessibilidade:** a auditoria `AUDITORIA_ACESSIBILIDADE_TI_VERDE_2026-08-20.md` aponta cerca de 382 avisos `jsx-a11y` em componentes legados, além de modais antigos a migrar para o padrão acessível.
4. **agent-v5** depende de certificado de assinatura de código.
5. **Repositório público:** contém todo o backend. Avaliar torná-lo privado.

## 9. Como trabalhar nestes projetos

- **Mudança exata e conhecida** → editar o código (aqui no Git ou direto no sandbox do Base44) e criar um checkpoint.
- **Mudança que ainda precisa de design** → turno do Builder AI do Base44 (consome créditos).
- Antes de editar: confirmar que o app não está `processing` no Base44 e que o Git está na mesma versão do app.
- Rodar `npm run lint`, `npm run build` e os testes relevantes em `tests/` antes de concluir.
- Não publicar: a publicação é manual pelo dono.
