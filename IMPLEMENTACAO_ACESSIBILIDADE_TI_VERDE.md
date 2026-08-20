# Implementação — Acessibilidade e TI Verde

Data: 20/08/2026

## Entregas principais

- Barra global de acessibilidade com alto contraste, redução de movimentos e ampliação do texto.
- Link “Pular para o conteúdo”, foco visível, estados anunciados por leitores de tela e navegação por teclado nos fluxos críticos.
- Página pública `/acessibilidade` com declaração, recursos e canal para relato de barreiras.
- Página pública `/ti-verde` com práticas de vida útil, manutenção, suporte remoto, energia e economia circular.
- Painel autenticado `/intranet/sustentabilidade` e versão móvel `/m/sustentabilidade`.
- Permissão própria `sustainability.read`, habilitada por padrão para administrador e gestor.
- Filtros de TI Verde por empresa autorizada, tipo de ativo, categoria, situação e pesquisa.
- Função `listSustainabilityData` para impedir que o navegador receba dados de empresas fora do escopo do usuário.
- Campos de recondicionamento, descarte, fornecedor, certificado e observações de energia no patrimônio.
- Retenção padrão de 90 dias para capturas de tela e função administrativa `cleanupTelemetry`.
- Redução de consultas repetitivas quando a aba está oculta ou o dispositivo está sem conexão.
- Carregamento tardio de imagens não críticas e divisão dos módulos pesados da compilação.
- Verificação automática de acessibilidade integrada ao ESLint.

## Publicação no Base44

1. Envie o pacote completo ao repositório conectado.
2. Publique/atualize as entidades `PatrimonioItem` e `AssetScreenshot`.
3. Publique as funções `listSustainabilityData`, `cleanupTelemetry`, `submitAssetActivity`, `managePatrimonio` e `manageDemoData`.
4. Publique novamente o aplicativo.
5. Entre como administrador, abra **TI Verde** e teste a limpeza de capturas expiradas.
6. Teste site e painel com teclado, tema escuro, alto contraste, texto em 130% e celular.

## Política recomendada

- Capturas de produção: 90 dias por padrão.
- Capturas de demonstração: 30 dias por padrão.
- Exclusões automáticas devem ser agendadas no Base44 conforme a disponibilidade do plano.
- A remoção física do arquivo armazenado deve seguir a política do provedor; `cleanupTelemetry` remove o registro expirado da aplicação.

## Validações executadas

- TypeScript/jsconfig: aprovado.
- ESLint sem erros: aprovado.
- Compilação Vite de produção: aprovada.
- O mapa de monitoramento agora declara explicitamente a dependência `leaflet`.

## Observação de conformidade

As melhorias criam uma base alinhada à WCAG 2.2 AA e às boas práticas de sustentabilidade digital. A conformidade integral exige auditoria manual com teclado, leitor de tela, contraste e usuários reais, além da correção progressiva dos avisos apontados pelo lint de acessibilidade.
