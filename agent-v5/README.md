# Sentix Agent v5 - atualizador independente

Esta pasta contem a primeira fundacao de producao do novo mecanismo de atualizacao do agente.

## O que foi resolvido

- O atualizador e um processo separado do agente.
- Cada maquina recebe uma credencial individual durante o enrollment.
- Downloads interrompidos sao retomados pelo arquivo `.part`.
- O pacote e validado por tamanho, SHA-256 e assinatura Authenticode.
- Cada versao e instalada em uma pasta separada.
- A versao anterior permanece disponivel para rollback.
- O painel recebe eventos de todas as etapas.
- Falhas usam backoff de 5 min, 15 min, 1 h, 4 h e 12 h.
- Um release e pausado automaticamente quando atinge o limite de falhas configurado.

## Compilacao local

Execute no PowerShell:

```powershell
.\agent-v5\build.ps1
```

O build usa o compilador do .NET Framework presente no Windows e gera binarios em `agent-v5/dist-unsigned`.

O roteiro completo de migracao esta em `MIGRATION.md`.

## Assinatura obrigatoria

Os binarios gerados localmente sao apenas para validacao. Antes de qualquer instalacao em cliente, obtenha um certificado de Code Signing para a TEC.IN MSP e execute:

```powershell
.\agent-v5\sign-binaries.ps1 -CertificateThumbprint "THUMBPRINT_DO_CERTIFICADO"
```

Nao crie exclusoes globais no antivirus para a pasta do agente.

## Enrollment

1. No painel, gere um token de instalacao para a empresa.
2. Mantenha `SentixAgentSetup.exe` e `SentixUpdater.exe` na mesma pasta.
3. Execute o instalador assinado como administrador:

```text
SentixAgentSetup.exe --enrollment-token TOKEN --channel pilot
```

O token de instalacao e trocado por uma credencial exclusiva da maquina e depois apagado do arquivo de configuracao.

## Formato do pacote do agente

Cada release publicado deve ser um ZIP imutavel contendo o executavel principal assinado, por padrao:

```text
SentixAgent.exe
demais arquivos necessarios pelo agente
```

O agente deve atualizar `C:\ProgramData\Sentix\agent-health.json` depois de iniciar:

```json
{
  "version": "5.0.0",
  "status": "healthy",
  "updated_at": "2026-08-03T12:00:00Z"
}
```

Sem essa confirmacao, o atualizador restaura automaticamente a versao anterior.

## Empacotamento do release

Depois de assinar o agente principal e todas as DLLs do pacote, gere o ZIP imutavel e os metadados para o painel:

```powershell
.\agent-v5\package-agent-release.ps1 `
  -AgentDirectory "C:\build\SentixAgent\5.0.0" `
  -Version "5.0.0" `
  -CertificateThumbprint "THUMBPRINT_DO_CERTIFICADO"
```

O script recusa qualquer `.exe` ou `.dll` sem assinatura Authenticode valida do certificado informado.
