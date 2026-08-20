# Reavaliação — Acessibilidade e TI Verde

Data: 20/08/2026

## Conclusão executiva

O site e o SENTIX possuem agora uma base sólida de acessibilidade e sustentabilidade digital, mas ainda não devem ser declarados integralmente conformes com WCAG 2.2 AA. A conformidade completa exige corrigir componentes legados e executar testes manuais com teclado, leitor de tela, zoom, contraste e dispositivos móveis.

## Acessibilidade — itens aprovados

- Idioma principal `pt-BR` definido no documento.
- Link global para pular ao conteúdo.
- Foco visível global.
- Alto contraste com estado visual e programático, ampliação real de 100% a 200% e redução de movimentos persistidos no navegador.
- Preferência `prefers-reduced-motion` respeitada.
- Animações do React/Framer Motion também respeitam a escolha manual de movimento reduzido.
- Controles de texto com botões de aumentar/diminuir, controle deslizante e valor anunciado.
- Rotas e páginas públicas de acessibilidade.
- Diálogos críticos de chamado, conversa e feedback com nome acessível, foco contido, Escape e restauração do foco.
- Estados de carregamento e mensagens importantes anunciados por tecnologias assistivas.
- Ícones compactos da Agenda, TI Verde e Demo com nomes acessíveis.
- ESLint com regras `jsx-a11y` incorporado ao projeto.

## Acessibilidade — pendências

- A análise estática ainda registra aproximadamente 382 avisos `jsx-a11y` em componentes legados.
- Principais classes: controles sem nome explícito, `label` sem associação ao campo, e elementos não interativos com clique sem equivalente de teclado.
- Modais antigos de ativos, agenda, usuários, relatórios e monitoramento ainda precisam ser migrados para o mesmo padrão acessível dos diálogos críticos.
- Contraste real do tema claro e escuro precisa ser medido estado a estado; o modo de alto contraste não substitui o contraste mínimo do tema padrão.
- É necessário validar reflow em 320 px e zoom de 200%/400%, além de NVDA ou leitor equivalente.

Status: **conformidade parcial; não emitir ainda declaração de WCAG 2.2 AA integral**.

## Validação funcional dos controles

- Escala de texto: aprovado. No teste automatizado, 150% alterou um título de 60 px para 90 px.
- Alto contraste: aprovado. Estado `aria-pressed`, indicação visual e cores calculadas foram atualizados.
- Redução de movimento: aprovado. Animações CSS e Framer Motion foram desativadas.
- Restaurar padrão: aprovado. Classes, cores e escala retornaram ao estado inicial.
- Persistência: aprovado. Contraste e escala permaneceram ativos após recarregar e foram aplicados antes da primeira renderização.

## TI Verde — itens aprovados

- Página pública com linguagem transparente e sem alegações ambientais não comprovadas.
- Permissão independente `sustainability.read`.
- Administrador com visão total e gestor habilitado por padrão.
- Segregação no servidor: gestor recebe somente empresas em que seu e-mail consta em `Client.shared_with`.
- Filtros por empresa, tipo de ativo, categoria, situação e pesquisa.
- Indicadores de vida útil, manutenção, atendimento remoto, reuso, doação e descarte certificado.
- Registro de recondicionamento, método de descarte, fornecedor, certificado e observações de energia.
- Capturas novas com prazo de retenção e função administrativa de limpeza.
- Consultas periódicas suspensas quando a página está oculta ou o dispositivo está offline.
- Imagens não críticas com carregamento tardio e módulos pesados separados na compilação.
- Dados de demonstração isolados dos dados de produção.

## TI Verde — pendências

- Agendar `cleanupTelemetry` para execução automática; hoje a interface permite execução administrativa manual.
- Confirmar no provedor a exclusão física do arquivo, não somente do registro da captura.
- Definir metodologia antes de publicar kWh, carbono ou deslocamentos evitados.
- Criar metas por período e histórico comparável por empresa.
- Avaliar tamanho e cache das imagens externas e continuar reduzindo módulos acima de 500 kB, ainda que estejam carregados sob demanda.

Status: **boas práticas operacionais implementadas; medição ambiental quantitativa ainda em evolução**.

## Referências

- WCAG 2.2: https://www.w3.org/TR/WCAG22/
- Web Sustainability Guidelines: https://www.w3.org/TR/web-sustainability-guidelines/
- Lei Brasileira de Inclusão — Lei 13.146/2015: https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2015/lei/l13146.htm
