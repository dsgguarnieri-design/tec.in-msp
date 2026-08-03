# Migracao segura do agente legado para o Sentix Agent v5

Esta migracao elimina a atualizacao por sobrescrita de script e passa a usar um atualizador independente, artefatos imutaveis, assinatura digital e rollback automatico.

## Estado desta entrega

- O atualizador automatico legado esta congelado no backend.
- O botao antigo permanece identificado como `Agente legado` apenas para contingencia e migracao.
- O novo plano de controle, telemetria, enrollment e painel administrativo estao implementados.
- O servico `SentixUpdater` e o instalador inicial estao implementados e compilam localmente.
- Nenhum binario nao assinado deve ser instalado em clientes.

## Pre-requisitos de producao

1. Certificado de Code Signing emitido para a TEC.IN MSP, preferencialmente EV.
2. `SentixUpdater.exe`, `SentixAgentSetup.exe`, `SentixAgent.exe` e todas as DLLs assinados e carimbados no tempo.
3. Artefato ZIP hospedado em URL HTTPS imutavel e controlada pela TEC.IN MSP.
4. Publicacao das quatro entidades e das funcoes `agentUpdater` e `manageAgentUpdates` no Base44.
5. O agente principal deve gravar `C:\ProgramData\Sentix\agent-health.json` somente depois de concluir a inicializacao e os testes internos.

## Ordem de implantacao

### 1. Preparar o painel

Publique as entidades:

- `AgentRelease`
- `AgentDevice`
- `AgentEnrollmentToken`
- `AgentUpdateEvent`

Publique as funcoes:

- `agentUpdater`
- `manageAgentUpdates`

Valide o novo botao `Atualizacoes do agente` em `/intranet/ativos`.

### 2. Assinar o bootstrap e o atualizador

Compile e assine:

```powershell
.\agent-v5\build.ps1
.\agent-v5\sign-binaries.ps1 -CertificateThumbprint "THUMBPRINT"
```

Distribua os dois executaveis assinados juntos:

- `SentixAgentSetup.exe`
- `SentixUpdater.exe`

### 3. Empacotar o agente principal

Depois de compilar e assinar o agente funcional:

```powershell
.\agent-v5\package-agent-release.ps1 `
  -AgentDirectory "C:\build\SentixAgent\5.0.0" `
  -Version "5.0.0" `
  -CertificateThumbprint "THUMBPRINT"
```

O script recusa DLLs ou executaveis sem assinatura valida, impede sobrescrita do ZIP e gera SHA-256 e tamanho para cadastro no painel.

### 4. Fazer o piloto

1. Cadastre o release como `draft` e rollout de 0%.
2. Gere um token para uma maquina interna.
3. Instale o bootstrap assinado com canal `pilot`.
4. Publique o release em 5% somente depois de validar download, instalacao, marcador de saude e rollback.
5. Expanda na ordem 5%, 10%, 25%, 50% e 100%, com pelo menos 24 horas entre etapas.

O backend pausa o release quando a taxa de falhas alcanca o limite configurado. Nao retome sem identificar a causa.

### 5. Migrar a frota existente

Cada equipamento antigo precisa de uma unica intervencao final para instalar o bootstrap assinado. Depois disso, as atualizacoes passam a ser autonomas. Use tokens individuais, com validade curta e uso unico.

## Criterios de liberacao

- 20 maquinas internas atualizadas sem intervencao manual.
- Taxa de sucesso minima de 98% no piloto.
- Teste de interrupcao de rede retomando o download.
- Teste de pacote adulterado sendo recusado.
- Teste de assinatura incorreta sendo recusada.
- Teste de falha de saude executando rollback.
- Teste com Bitdefender ativo sem exclusao ampla de pasta.
- Dashboard exibindo progresso, erro, proxima tentativa e resultado final.

## Regra de seguranca

Nao crie exclusoes globais no antivirus e nao publique BAT, PowerShell temporario ou executavel sem assinatura como mecanismo de atualizacao. Uma excecao temporaria em laboratorio nao e criterio de producao.
