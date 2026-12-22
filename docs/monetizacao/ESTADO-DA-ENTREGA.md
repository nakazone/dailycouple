# Apoiar o DailyCouple — estado da entrega

22 de dezembro de 2026.

## Implementado

- Entrada Conta → DailyCouple → Apoiar o DailyCouple, sem alterar as abas existentes.
- Rota /account/support com textos PT-BR/EN-US, finalidade, gratuidade e FAQ expansível.
- Estados indisponível, carregando e erro com nova tentativa; Voltar ao app funciona também sem sessão.
- Consulta autenticada GET /v1/support, com Cache-Control no-store, catálogo vazio e nenhum dado pessoal.
- POST /v1/support/checkout autenticado sempre responde 503 support_not_available e não produz efeitos.
- Nenhum SKU, preço cobrável, checkout, Pix, segredo, recebedor fictício ou cobrança. Não há controle público que habilite pagamentos.
- Plano e backlog de implementação comercial separados da ativação por parceiro, mercado e canal.

## Verificações locais executadas

- Typecheck de mobile e API: passou.
- Suíte existente do app: 72 testes passaram em 12 arquivos.
- API, testes específicos support.test.ts: 5 passaram; exercitam autenticação, independência do vínculo, dados mínimos e bloqueio de payload forjado/retries sem banco ou provedor.
- Lint dos oito arquivos mobile alterados, com eslint-config-expo 58.0.4 em ferramenta temporária: passou sem avisos. O projeto não tinha configuração de lint; não foram adicionadas dependências de lint ao aplicativo.
- Prévia web compilada pelo Expo e verificada no Chrome com viewport de celular: entrada pela Conta, indisponibilidade, FAQ, falha/nova tentativa, PT/EN e retorno sem sessão. Nenhum erro JavaScript ou pedido de checkout observado.
- As verificações visuais usaram respostas locais simuladas e uma conta ilustrativa. Não são prova de pagamento ou de integração com fornecedor. As rotas da API foram exercitadas separadamente pelos testes reais de aplicação, sem banco.

## Ainda não ativado ou validado

Recebedor/empresa, contas de cobrança, revisão de canal/storefront, produtos e catálogo de loja, SDK/adaptador real, confirmação de transações, conciliação financeira e reembolsos. As demais capacidades comerciais do plano são etapas posteriores, não código declarado como concluído.

Não foram executados compra real, teste em aparelho, suíte completa da API com Postgres, merge ou deploy de produção nesta entrega. O aplicativo continua gratuito independentemente do apoio.
