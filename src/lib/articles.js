export const ARTICLES = [
  {
    slug: "backup-em-nuvem-corporativo",
    title: "Backup em Nuvem Corporativo: Proteção Definitiva para Empresas",
    excerpt: "Entenda como o backup em nuvem corporativo protege seus dados com criptografia AES-256, imutabilidade e recuperação rápida — e por que toda empresa precisa de uma estratégia de backup moderna.",
    category: "Backup",
    readTime: "6 min de leitura",
    date: "2026-07-01",
    keywords: "backup em nuvem corporativo, backup para empresas, backup na nuvem, backup corporativo",
    content: [
      {
        type: "paragraph",
        text: "Em um cenário onde dados são o ativo mais valioso de qualquer empresa, o backup em nuvem corporativo deixou de ser uma opção para se tornar uma necessidade estratégica. Seja para proteger informações de clientes, transações financeiras ou propriedade intelectual, uma estratégia de backup robusta é a linha de defesa mais crítica da sua infraestrutura de TI."
      },
      {
        type: "heading",
        text: "O que é backup em nuvem corporativo?"
      },
      {
        type: "paragraph",
        text: "Backup em nuvem corporativo é uma solução de proteção de dados que armazena cópias em data centers remotos, com criptografia e arquiteturas redundantes conforme o provedor contratado. SLAs, RTOs e controles contra ransomware precisam ser definidos e validados para cada ambiente."
      },
      {
        type: "heading",
        text: "Por que sua empresa precisa de backup em nuvem?"
      },
      {
        type: "list",
        items: [
          "Proteção contra ransomware: quando corretamente configurados, Object Lock e WORM reduzem o risco de alteração ou exclusão durante o período de retenção.",
          "Recuperação planejada: o RTO (Recovery Time Objective) deve ser dimensionado conforme volume, conexão, criticidade e modalidade de restauração.",
          "Escalabilidade infinita: cresça de 100 GB a 100 TB sem trocar hardware ou reconfigurar políticas.",
          "Multiplataforma: proteja Windows Server, Linux, macOS, VMware, Hyper-V, Proxmox, Microsoft 365 e Google Workspace em uma única solução.",
          "Governança: use logs, retenção e controles técnicos para apoiar requisitos aplicáveis; certificações pertencem ao escopo da organização ou do provedor certificado."
        ]
      },
      {
        type: "heading",
        text: "Criptografia AES-256: o que significa?"
      },
      {
        type: "paragraph",
        text: "AES-256 é o padrão de criptografia usado por governos e instituições financeiras em todo o mundo. Cada arquivo é criptografado antes de sair da sua infraestrutura e permanece protegido em trânsito (SSL/TLS) e em repouso. As chaves de criptografia ficam sob seu controle, garantindo que nem mesmo o provedor de backup consiga acessar seus dados."
      },
      {
        type: "heading",
        text: "Como escolher um provedor de backup corporativo?"
      },
      {
        type: "paragraph",
        text: "Ao avaliar provedores de backup, verifique: suporte a múltiplas plataformas, SLA de recuperação, certificações de conformidade, imutabilidade dos backups (Object Lock/WORM), monitoramento proativo e suporte técnico em português. A TEC.IN MSP oferece todos esses recursos com gestão totalmente gerenciada — você foca no seu negócio, nós cuidamos da proteção."
      },
      {
        type: "heading",
        text: "Conclusão"
      },
      {
        type: "paragraph",
        text: "O backup em nuvem corporativo é uma camada essencial da continuidade. Criptografia, imutabilidade e metas de recuperação precisam ser configuradas e testadas conforme o ambiente. Solicite um diagnóstico gratuito com a TEC.IN MSP para dimensionar a estratégia adequada."
      }
    ]
  },
  {
    slug: "protecao-contra-ransomware",
    title: "Como Proteger Sua Empresa Contra Ransomware: Guia Completo",
    excerpt: "Ransomware é a maior ameaça digital para empresas. Aprenda estratégias de proteção, backup imutável e recuperação de dados para manter sua operação segura.",
    category: "Segurança",
    readTime: "8 min de leitura",
    date: "2026-06-25",
    keywords: "proteção contra ransomware, backup imutável, recuperação após ransomware, segurança de dados",
    content: [
      {
        type: "paragraph",
        text: "Ransomware é um tipo de malware que criptografa os dados da vítima e exige pagamento de resgate para liberá-los. Em 2025, ataques de ransomware atingiram níveis recorde, afetando desde pequenas empresas até grandes corporações e órgãos governamentais. A boa notícia: com a estratégia certa, sua empresa pode se proteger e recuperar-se rapidamente."
      },
      {
        type: "heading",
        text: "Como o ransomware se espalha?"
      },
      {
        type: "list",
        items: [
          "E-mails de phishing com anexos maliciosos ou links fraudulentos",
          "Vulnerabilidades não corrigidas em sistemas operacionais e aplicativos",
          "Conexões RDP (Remote Desktop Protocol) expostas com senhas fracas",
          "Pen drives e dispositivos infectados conectados à rede corporativa",
          "Ataques direcionados a provedores de serviços (supply chain attacks)"
        ]
      },
      {
        type: "heading",
        text: "A defesa definitiva: backup imutável"
      },
      {
        type: "paragraph",
        text: "A proteção mais eficaz contra ransomware é o backup imutável. Diferente de backups tradicionais, os backups imutáveis utilizam tecnologia WORM (Write Once, Read Many) e Object Lock, que impedem que qualquer pessoa — incluindo administradores com acesso comprometido — altere ou exclua as cópias de backup durante o período de retenção configurado."
      },
      {
        type: "paragraph",
        text: "Mesmo que o ransomware consiga criptografar todos os servidores e estações de trabalho, suas cópias imutáveis permanecem intactas. Você simplesmente restaura os dados a partir do backup e volta a operar sem pagar resgate."
      },
      {
        type: "heading",
        text: "Estratégia de proteção em camadas"
      },
      {
        type: "list",
        items: [
          "Antivírus corporativo gerenciado (ex: Kaspersky Endpoint Security) com detecção comportamental",
          "Backup imutável em nuvem com retenção mínima de 30 dias",
          "Segmentação de rede com VLANs para limitar a propagação",
          "Autenticação multifator (MFA) em todos os acessos remotos",
          "Patches de segurança aplicados regularmente",
          "Treinamento de colaboradores contra phishing",
          "Monitoramento 24/7 com alertas proativos"
        ]
      },
      {
        type: "heading",
        text: "Plano de recuperação após ransomware"
      },
      {
        type: "paragraph",
        text: "Se sua empresa for atacada, siga estes passos: 1) Isole as máquinas infectadas da rede; 2) Não pague o resgate (não há garantia de recuperação e incentiva novos ataques); 3) Restaure os dados a partir do backup imutável; 4) Invistigue a origem do ataque e feche as brechas; 5) Reforce a estratégia de segurança."
      },
      {
        type: "heading",
        text: "Conclusão"
      },
      {
        type: "paragraph",
        text: "Ransomware é uma ameaça real e crescente, mas com backup imutável, antivírus corporativo e boas práticas de segurança, sua empresa pode resistir a qualquer ataque. A TEC.IN MSP implementa todas essas camadas de proteção de forma gerenciada. Solicite um diagnóstico gratuito."
      }
    ]
  },
  {
    slug: "backup-microsoft-365",
    title: "Por Que Sua Empresa Precisa de Backup para Microsoft 365",
    excerpt: "Muitas empresas acham que o Microsoft 365 já inclui backup. Descubra por que você precisa de uma solução de backup dedicada para proteger e-mails, SharePoint, Teams e OneDrive.",
    category: "Cloud",
    readTime: "5 min de leitura",
    date: "2026-06-20",
    keywords: "backup microsoft 365, backup exchange, backup sharepoint, backup teams, backup onedrive, m365 backup",
    content: [
      {
        type: "paragraph",
        text: "Microsoft 365 (M365) é a plataforma de produtividade mais usada no mundo corporativo. E-mails, documentos no SharePoint, arquivos no OneDrive e conversas no Teams — tudo fica na nuvem da Microsoft. Mas uma pergunta crítica: quem é responsável por fazer backup desses dados? A resposta pode surpreender."
      },
      {
        type: "heading",
        text: "O mito do backup nativo do M365"
      },
      {
        type: "paragraph",
        text: "A Microsoft opera com o modelo de responsabilidade compartilhada. Eles garantem disponibilidade do serviço e infraestrutura, mas a proteção dos dados — contra exclusão acidental, ataques de ransomware ou corrupção — é responsabilidade do cliente. A retenção nativa do M365 é limitada e não substitui uma solução de backup dedicada."
      },
      {
        type: "heading",
        text: "Riscos de não ter backup do M365"
      },
      {
        type: "list",
        items: [
          "Exclusão acidental: um colaborador deleta um arquivo importante do SharePoint e só percebe semanas depois",
          "Ransomware: ataques que criptografam arquivos do OneDrive e SharePoint",
          "Funcionários mal-intencionados: alguém apaga dados antes de se desligar da empresa",
          "Sincronização reversa: malware em um computador se propaga para a nuvem",
          "Retenção limitada: a lixeira do M365 mantém itens por apenas 14-93 dias"
        ]
      },
      {
        type: "heading",
        text: "Como funciona o backup cloud-to-cloud para M365"
      },
      {
        type: "paragraph",
        text: "O backup cloud-to-cloud conecta-se à sua conta do Microsoft 365 via API e copia automaticamente os dados para um armazenamento seguro e independente. Cada backup é incremental, point-in-time e imutável. Você pode restaurar um e-mail individual, um arquivo do SharePoint ou uma conversa inteira do Teams — com retenção configurável de meses ou anos."
      },
      {
        type: "heading",
        text: "O que proteger no M365"
      },
      {
        type: "list",
        items: [
          "Exchange Online (e-mails, contatos, calendários)",
          "SharePoint Online (sites, bibliotecas, listas)",
          "OneDrive for Business (arquivos pessoais)",
          "Microsoft Teams (canais, chats, arquivos)",
          "Groups do Microsoft 365"
        ]
      },
      {
        type: "heading",
        text: "Conclusão"
      },
      {
        type: "paragraph",
        text: "Assumir que o Microsoft 365 já tem backup é um risco que nenhuma empresa deveria correr. Com uma solução de backup cloud-to-cloud dedicada, você protege e-mails, documentos e comunicações contra qualquer cenário. A TEC.IN MSP implementa backup gerenciado para M365 com recuperação granular. Solicite um diagnóstico gratuito."
      }
    ]
  },
  {
    slug: "recuperacao-de-desastre",
    title: "Recuperação de Desastre: RTO e RPO Explicados para Empresas",
    excerpt: "RTO e RPO são os dois indicadores mais importantes da sua estratégia de backup. Entenda o que significam e como definir metas de recuperação para sua empresa.",
    category: "Estratégia",
    readTime: "7 min de leitura",
    date: "2026-06-15",
    keywords: "recuperação de desastre, RTO, RPO, disaster recovery, continuidade de negócios, plano de recuperação",
    content: [
      {
        type: "paragraph",
        text: "Quando um desastre acontece — seja um ataque de ransomware, falha de hardware, incêndio ou erro humano — a pergunta não é 'se' vai acontecer, mas 'quando'. A diferença entre uma empresa que sobrevive e uma que fecha está na sua estratégia de recuperação de desastre (Disaster Recovery). E dois conceitos são fundamentais: RTO e RPO."
      },
      {
        type: "heading",
        text: "O que é RTO (Recovery Time Objective)?"
      },
      {
        type: "paragraph",
        text: "RTO é o tempo máximo aceitável entre a interrupção de um serviço e sua recuperação completa. Em outras palavras: quanto tempo sua empresa consegue ficar parada antes que o impacto seja inaceitável? Uma empresa de e-commerce pode ter RTO de minutos, enquanto uma empresa tradicional pode aceitar algumas horas."
      },
      {
        type: "heading",
        text: "O que é RPO (Recovery Point Objective)?"
      },
      {
        type: "paragraph",
        text: "RPO é o volume máximo de dados que sua empresa aceita perder em um desastre. Se você faz backup a cada 24 horas, seu RPO é de 24 horas — ou seja, você pode perder até um dia inteiro de trabalho. Quanto menor o RPO, mais frequente precisa ser o backup."
      },
      {
        type: "heading",
        text: "Como definir RTO e RPO para sua empresa"
      },
      {
        type: "paragraph",
        text: "Comece mapeando seus sistemas críticos. Para cada sistema, responda: quantas horas conseguimos operar sem ele? (define o RTO) e quantas horas de dados estamos dispostos a perder? (define o RPO). Sistemas financeiros e de atendimento ao cliente tipicamente exigem RTO < 1h e RPO < 15min."
      },
      {
        type: "heading",
        text: "Tabela de referência RTO/RPO por cenário"
      },
      {
        type: "list",
        items: [
          "Crítico: RTO < 1 hora, RPO < 15 minutos (sistemas financeiros, e-commerce, ERP)",
          "Importante: RTO < 4 horas, RPO < 1 hora (e-mail, CRM, sistemas internos)",
          "Normal: RTO < 24 horas, RPO < 24 horas (arquivos, sistemas secundários)",
          "Arquivo: RTO flexível, RPO semanal (dados históricos, backups antigos)"
        ]
      },
      {
        type: "heading",
        text: "Como a TEC.IN MSP dimensiona o RTO"
      },
      {
        type: "paragraph",
        text: "A arquitetura é dimensionada conforme cada ambiente e pode combinar backups incrementais, síntese de full, modalidades de inicialização rápida e monitoramento. O RTO final depende da plataforma, do volume, da conexão e do plano contratado, e deve ser validado em testes controlados."
      },
      {
        type: "heading",
        text: "Conclusão"
      },
      {
        type: "paragraph",
        text: "Definir RTO e RPO é o primeiro passo de qualquer estratégia de recuperação de desastre. Sem essas metas, você não sabe se seu backup é suficiente. A TEC.IN MSP ajuda sua empresa a definir e implementar metas de recuperação adequadas ao seu negócio. Solicite um diagnóstico gratuito."
      }
    ]
  },
  {
    slug: "seguranca-microsoft-365-empresas",
    title: "Microsoft 365: 5 configurações de segurança que toda empresa deveria revisar",
    excerpt: "A maior parte dos incidentes em Microsoft 365 começa em configurações simples deixadas no padrão. Veja os cinco pontos que revisamos primeiro no ambiente dos nossos clientes.",
    category: "Cloud",
    readTime: "7 min de leitura",
    date: "2026-12-04",
    keywords: "segurança microsoft 365, mfa, contas administrativas, protocolos legados, backup microsoft 365",
    content: [
      {
        type: "paragraph",
        text: "O Microsoft 365 é a base de trabalho de boa parte das empresas que atendemos. Ele já vem com recursos de segurança relevantes, mas muitos deles só protegem de fato quando são configurados. O que vemos com frequência é um tenant recém-criado, com as opções padrão ativas e sem ninguém revisando quem tem acesso ao quê. A maior parte dos incidentes que encontramos começa exatamente aí, em ajustes simples que ficaram no padrão. Estes são os cinco pontos que a TEC.IN revisa primeiro no ambiente dos nossos clientes."
      },
      {
        type: "heading",
        text: "1) MFA para todos os usuários"
      },
      {
        type: "paragraph",
        text: "A autenticação multifator é a barreira mais eficiente contra o uso indevido de credenciais vazadas ou adivinhadas. Não faz sentido aplicá-la apenas à diretoria: qualquer conta comprometida abre caminho para e-mails fraudulentos, acesso a arquivos e movimentação lateral dentro do tenant. Recomendamos habilitar MFA para toda a base de usuários, com métodos adequados ao perfil de cada pessoa e um processo claro para novos colaboradores desde o primeiro acesso."
      },
      {
        type: "heading",
        text: "2) Contas administrativas separadas e com o mínimo de privilégio"
      },
      {
        type: "paragraph",
        text: "Uma prática comum e arriscada é usar a mesma conta para o dia a dia e para administrar o ambiente. Quando essa conta é comprometida, o atacante herda todos os privilégios de uma vez. O caminho é separar contas administrativas das contas de uso diário, atribuir apenas as funções realmente necessárias para cada responsabilidade e revisar periodicamente quem ocupa cada função administrativa."
      },
      {
        type: "heading",
        text: "3) Bloqueio de protocolos de autenticação legados"
      },
      {
        type: "paragraph",
        text: "Protocolos antigos de e-mail e autenticação, mantidos por compatibilidade com sistemas muito antigos, não suportam os controles modernos de segurança. Em muitos ambientes eles continuam ativos sem que ninguém saiba quais aplicações ainda dependem deles. Antes de bloquear, é necessário identificar o que usa cada protocolo, ajustar o que for possível e só então desativar o que não é mais necessário, com acompanhamento nos dias seguintes."
      },
      {
        type: "heading",
        text: "4) Retenção e backup dos dados"
      },
      {
        type: "paragraph",
        text: "O Microsoft 365 mantém o serviço disponível, mas isso não é a mesma coisa que ter backup dos seus dados. Lixeiras, retenção nativa e versionamento têm limites de tempo e não cobrem todos os cenários de exclusão, erro humano ou comprometimento de conta. Uma solução de backup dedicada, com retenção definida em conjunto com a empresa e testes de restauração, é o que permite recuperar um e-mail, uma biblioteca do SharePoint ou um canal do Teams quando necessário."
      },
      {
        type: "heading",
        text: "5) Alertas e revisão periódica de acessos"
      },
      {
        type: "paragraph",
        text: "Configuração sem acompanhamento volta a ficar desatualizada. Vale revisar periodicamente quem tem acesso ao ambiente, quais contas estão inativas, quais aplicações estão autorizadas e quais alertas fazem sentido para o seu contexto. Um conjunto pequeno de alertas bem escolhido, revisado com regularidade, informa mais do que dezenas de avisos que ninguém lê."
      },
      {
        type: "heading",
        text: "Conclusão"
      },
      {
        type: "paragraph",
        text: "Nenhum desses cinco pontos exige um projeto complexo, mas todos exigem decisão e acompanhamento. A TEC.IN MSP revisa essas configurações no ambiente dos clientes e ajusta o que faz sentido para cada operação. Solicite um diagnóstico gratuito para avaliar como está o seu Microsoft 365 hoje."
      }
    ]
  },
  {
    slug: "migrar-para-azure-por-onde-comecar",
    title: "Migrar para o Azure: por onde começar sem parar a operação",
    excerpt: "Migrar para a nuvem não precisa ser um salto no escuro. Entenda as etapas que seguimos para levar servidores e dados para o Azure com segurança e custo sob controle.",
    category: "Cloud",
    readTime: "8 min de leitura",
    date: "2026-12-04",
    keywords: "migrar para azure, migração para nuvem, ambiente híbrido, entra id, custos azure",
    content: [
      {
        type: "paragraph",
        text: "Migrar para o Azure é uma decisão de negócio antes de ser uma decisão técnica. O objetivo não é apenas trocar servidores de lugar, e sim reduzir risco, ganhar flexibilidade e manter a operação funcionando durante a transição. O que costuma dar errado não é a nuvem em si, mas a falta de planejamento: migrar sem inventário, sem rede preparada ou sem plano de retorno. Estas são as etapas que seguimos para levar servidores e dados para o Azure com segurança e custo sob controle."
      },
      {
        type: "heading",
        text: "1) Inventário e avaliação do ambiente atual"
      },
      {
        type: "paragraph",
        text: "Antes de mover qualquer coisa, é preciso saber o que existe. Levantamos servidores, sistemas operacionais, aplicações, bancos de dados, volumes, dependências entre serviços, licenças e o consumo real de recursos. Essa avaliação mostra o que está saudável, o que já deveria ter sido atualizado e o que pode ser desligado sem impacto. Sem esse retrato, qualquer estimativa de custo é apenas suposição."
      },
      {
        type: "heading",
        text: "2) Definir o que migrar, o que modernizar e o que manter local"
      },
      {
        type: "paragraph",
        text: "Nem tudo precisa ir para a nuvem no mesmo formato em que está hoje. Parte dos sistemas ganha em migrar como está, parte se beneficia de uma atualização durante a mudança e parte faz sentido continuar local, por custo, latência ou dependência de equipamentos. O ambiente híbrido é uma opção legítima: o Azure e a infraestrutura local podem trabalhar juntos, com gestão unificada e regras claras de onde cada dado pode ficar."
      },
      {
        type: "heading",
        text: "3) Preparar rede, identidade e segurança antes das máquinas"
      },
      {
        type: "paragraph",
        text: "Máquinas migradas para uma rede mal desenhada apenas transferem o problema de lugar. Por isso a base vem primeiro: rede virtual segmentada, faixas de endereçamento definidas, conectividade com a sua estrutura atual quando necessário, identidade no Microsoft Entra ID e regras de acesso controlado. Com essa estrutura pronta, cada servidor migrado já nasce dentro de um padrão de segurança, e não precisa ser corrigido depois."
      },
      {
        type: "heading",
        text: "4) Migrar em janelas planejadas, com plano de retorno"
      },
      {
        type: "paragraph",
        text: "A migração é organizada em ondas, com janelas combinadas com a empresa e comunicação prévia às pessoas afetadas. Antes de cada virada, definimos o que precisa estar validado, quem acompanha a janela e como voltar atrás caso algo não se comporte como esperado. Ter um plano de retorno testado é o que permite migrar com tranquilidade: a equipe sabe exatamente o que fazer se for necessário interromper a mudança."
      },
      {
        type: "heading",
        text: "5) Backup, monitoramento e otimização de custos depois da migração"
      },
      {
        type: "paragraph",
        text: "A migração termina, mas a gestão continua. Depois da virada, configuramos backup das cargas migradas, monitoramento com alertas e revisão periódica de dimensionamento. É nessa etapa que os custos se estabilizam: recursos superdimensionados são ajustados, ambientes de teste são desligados quando não estão em uso e o consumo passa a ser acompanhado com critério, em vez de descoberto na fatura."
      },
      {
        type: "heading",
        text: "Conclusão"
      },
      {
        type: "paragraph",
        text: "Migrar para o Azure com previsibilidade depende menos de pressa e mais de sequência: inventário, decisão sobre o que migrar, base de rede e identidade, janelas planejadas e gestão contínua. A TEC.IN MSP conduz esse processo no ritmo de cada empresa. Solicite um diagnóstico gratuito para avaliar o seu ambiente e o que faz sentido migrar primeiro."
      }
    ]
  },
];

export function getArticleBySlug(slug) {
  return ARTICLES.find((article) => article.slug === slug);
}