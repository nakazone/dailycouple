# DailyCouple — implementação agora, ativação comercial depois

22 de dezembro de 2026. Plano de execução v4.

Este plano consolida a execução das frentes comerciais e de apoio voluntário definidas para o DailyCouple. Define o que desenvolver antes dos afiliados e o que depende de liberação externa. Não comprova implementação, teste, aprovação de parceiro ou pagamento executado. O estado real de cada entrega deve ser registrado pelo desenvolvimento.

## 1. Objetivo e fronteiras

O casal deve conseguir compartilhar o dia, planejar encontros, guardar desejos e preparar memórias sem depender de parceiros comerciais. Afiliados e pagamentos entram como capacidades independentes, desativadas inicialmente.

A seção **Apoiar o DailyCouple / Support DailyCouple** pode ser implementada e acessada agora. Nesta primeira entrega, informa o propósito e a gratuidade e apresenta o estado indisponível. Não coleta dinheiro nem simula cobrança bem-sucedida.

O recebedor, as credenciais e a contratação da operação ainda não estão definidos. A hipótese All In LLC não equivale a uma entidade já constituída ou a um cadastro aprovado. Este documento não depende de decidir agora uma estrutura empresarial.

## 2. Como opera no app

A direção visual anterior organiza Hoje / Agenda / Momentos / Nós. O código atual também possui acessos próprios de Mapa e Conta; esta entrega preserva essa navegação e acrescenta **Conta → DailyCouple → Apoiar o DailyCouple**, acessível pelo avatar/Conta existente. Não cria uma aba comercial nem uma seção de assinatura.

| Entrada | Funciona antes da monetização | Evolução habilitada posteriormente |
|---|---|---|
| Nós → Desejos | Salvar desejo, URL original, destinatário e preparo privado | Consultar fornecedor elegível por link comercial identificado |
| Agenda → Reencontro | Destino, datas, checklist e referências escolhidas | Abrir pesquisa/reserva no parceiro habilitado |
| Momentos → Memórias físicas | Seleção autoral, composição e prévia local/privada | Cotação, checkout, autorização de produção e acompanhamento reais |
| Agenda → Jantar juntos | Proposta, aceite, dois fusos e escolhas independentes | Abertura externa permitida; pedidos por API somente com contrato específico |
| Conta → DailyCouple → Apoiar | Propósito, gratuidade e disponibilidade | Apoio único pelo canal/plataforma autorizado |

Os recursos próprios ficam úteis mesmo se todas as capacidades comerciais estiverem desligadas. Um link comum salvo pela pessoa mantém sua origem; não receberá afiliação silenciosa. Abertura de link, retorno ao app ou marcação manual nunca confirmam compra, reserva, entrega ou comissão.

## 3. Seção Apoiar: primeira entrega

### Entrada e conteúdo

Entrada permanente e discreta no menu da conta: **Apoiar o DailyCouple**. A seção pode existir no código e na interface antes de abrir a empresa ou configurar pagamentos. Não depende de ter vínculo ativo com um parceiro.

Texto PT-BR:

> Ajude o DailyCouple a continuar gratuito
> Você pode apoiar a manutenção do app com uma contribuição única e voluntária. Todas as funcionalidades continuam disponíveis para todos, com ou sem contribuição.

Estado atual:

> O apoio ainda não está disponível. Você pode continuar usando todas as funcionalidades gratuitamente.

Ação atual: **Voltar ao app**. Nenhum botão de pagar habilitado, checkout externo, Pix, QR de pagamento ou valor cobravel fictício. Não exibir detalhes internos da LLC, credenciais ou negociação de políticas ao usuário.

Texto EN-US:

> Help keep DailyCouple free
> You can support the app with a one-time, voluntary contribution. Every feature remains available to everyone, with or without a contribution.

Estado indisponível:

> Support payments are not available yet. You can keep using every feature for free.

Ação: **Back to the app**.

### Após ativação autorizada

Escolher uma opção real retornada pelo catálogo do canal → revisar preço/moeda, recebedor, finalidade e pagamento único → abrir a experiência oficial de cobrança → aguardar confirmação verificada → agradecer.

Sem assinatura, renovação automática, tema, selo, emoji, XP, voto, prioridade, capacidade extra ou exposição da contribuição ao parceiro. Recusar ou cancelar não altera nenhum recurso. Pagamento é individual, não uma carteira conjunta.

Valores de V3 são hipóteses para teste. Só mostrar opções cobraveis em produção quando forem produtos/preços reais e localizados. Uma prévia de valores simulados fica restrita ao ambiente de desenvolvimento e recebe marcação clara de demonstração.

## 4. Estados visíveis e origem da verdade

| Estado | O que o app mostra | O que pode acontecer |
|---|---|---|
| Indisponível | Apoio ainda não disponível; gratuidade preservada | Voltar ao app |
| Carregando catálogo | Indicador breve e acessível | Nenhuma cobrança |
| Disponível | Opções reais, preço localizado e apoio único | Iniciar experiência oficial |
| Cancelado pela pessoa | Confirmação de cancelamento, sem culpa ou pressão | Retornar ao app ou nova escolha explícita |
| Pendente | Aguardando confirmação; não cobrar de novo | Consultar estado |
| Confirmado | Agradecimento e comprovante privado | Encerrar fluxo |
| Falha conhecida | Erro legível e tentativa segura | Nova ação conforme estado real |
| Resultado incerto | Pagamento em conferência | Conciliar antes de nova tentativa |
| Reembolsado | Histórico privado atualizado | Nenhuma função retirada |

O parceiro não vê valor, contribuição, recusa ou histórico. Confirmação vem da loja/processador verificada no servidor, não de parâmetro da URL nem do cliente. Na primeira entrega indisponível, nenhum desses estados financeiros pode ser fabricado para parecer uma transação real.

## 5. Capacidades e bloqueios no backend

Cada capacidade tem uma chave própria, com **provedor + modo + entidade contratante + canal + mercado/storefront + moeda + revisão do contrato**. País de entrega, destino da viagem e storefront de pagamento são campos diferentes; não inferi-los pelo idioma ou GPS.

Exemplos de modos distintos: link afiliado, catálogo autorizado, reserva, pedido de consumidor, produção física e apoio avulso. Aprovação de link não libera catálogo/API; aprovação do site não libera automaticamente app; API de estabelecimento não vira checkout de consumidor.

Registrar separadamente:

| Dimensão | Estados propostos | Significado |
|---|---|---|
| Aprovação | não solicitada, pendente, aprovada, rejeitada, suspensa, expirada | Permissão comercial/documental para aquele escopo |
| Configuração | ausente, incompleta, configurada, inválida | Dados, identificadores e credenciais necessários presentes |
| Validação | não executada, aprovada, falhou | Provas reais do fluxo aplicável executadas |
| Liberação | desligada, ligada | Decisão operacional registrada após cumprir as demais condições |

**Aprovado não significa configurado. Configurado não significa aprovado.** Uma variável pública do aplicativo ou botão escondido não habilita operações no servidor.

Permitir uma nova operação somente quando todas as condições aplicáveis forem válidas: aprovação/vigência, configuração, validação, liberação, canal/mercado e recebedor. Estado desconhecido falha fechado. Segredos ficam no servidor. Usuários comuns não alteram capacidades ou estados financeiros.

Contrato implementado nesta primeira fatia: GET /v1/support autenticado devolve status=unavailable, reason=not_configured, one_time=true, benefits=false e offers=[]. POST /v1/support/checkout autenticado responde 503 support_not_available, sem processar corpo, banco ou provedor. Não há adaptador de pagamento nesta entrega, e uma variável de ambiente não o habilita. Nenhuma resposta expõe contratos ou credenciais. A ativação futura precisa implementar e verificar o adaptador e revalidar a capacidade na execução, mesmo que uma tela antiga ainda mostre o botão.

Suspensão bloqueia novas operações e conserva somente conciliação, comprovantes, suporte e pós-compra autorizados. Troca de configuração ou desconexão invalida jobs/callbacks obsoletos; não reativa capacidade antiga.

## 6. Desenvolvimento e dados simulados

Fixtures existem apenas em testes/desenvolvimento, identificadas como demonstração. Não inventar tags afiliadas, IDs de loja, endpoints oficiais, reservas, pedidos, credenciais ou comissões para usar em produção.

Separar adaptador simulado e adaptador real; a build de produção não aceita selecionar o simulado por parâmetros do cliente. Dados simulados não entram no ledger, relatórios de caixa ou eventos de produção.

Usar links comuns somente quando forem fornecidos pela pessoa ou corresponderem a uma abertura pública legítima, com a origem indicada e sem alegação de afiliação. Não copiar imagens, preços ou disponibilidade de catálogo sem a fonte/licença aplicável.

## 7. Fatias de implementação

| Fase | Construir agora | Critério para concluir a fase interna | Dependência externa que continua aberta |
|---|---|---|---|
| I0 — inventário | Inspecionar app/API existentes, navegação, dados e testes; registrar status | Escopo atual mapeado, diferenças documentadas, sem reescrever arquitetura válida | Nenhuma para o inventário |
| I1 — seção Apoiar | Rota/menu, PT/EN, estado indisponível e acessibilidade | Acesso real pelo app; nenhum pagamento possível por UI ou chamada direta | Recebedor, política/canal e produtos de cobrança |
| I2 — base de capacidades | Modelo protegido, leitura pública mínima, guardas e auditoria sanitizada | Cenários de desativação/escopo errados bloqueados no servidor | Aprovações e credenciais reais |
| I3 — jornadas próprias | Desejos, preparo privado, reencontro e seleção de memórias, conforme estado do núcleo | Fluxos úteis com capacidades externas desligadas; origem manual explícita | Nenhuma para os recursos próprios |
| I4 — adaptadores e contratos | Interfaces por modo; mocks de desenvolvimento e testes de falha | Isolamento entre simulado/real e estados pendentes verificáveis | Documentação/API concedidas; ajustes posteriores podem ser necessários |
| I5 — ativação por capacidade | Configurar somente um canal aprovado e executar prova real controlada | Checklist de ativação cumprido e evidência registrada | Aprovação, dados do recebedor, credenciais e autorização para efeitos reais |
| I6 — piloto e conciliação | Monitorar líquido por moeda, falhas, reclamações e custo | Relatório observado e decisão de manter/ampliar/suspender | Volume e qualidade observados |

I1 pode avançar sem I3 completo; não precisa terminar todas as expansões do app para exibir uma seção de apoio indisponível. I5 é independente por provedor/canal/modo. Não aguardar Uber API para ativar um afiliado de presente já autorizado, nem liberar impressão apenas porque um link afiliado passou.

## 8. Gatilhos de ativação por funcionalidade

| Capacidade | Evidência mínima antes de ligar |
|---|---|
| Link afiliado de presente | Conta e canal aprovados, mercado atendido, identificação comercial, URL/formato permitido e fluxo externo verificado |
| Catálogo | Acesso e licença de conteúdo específicos; moeda, dados e atualização reais; ausência de scraping |
| Hospedagem externa | Parceiro/canal aprovados e destino/datas enviados conforme contrato; retorno sem reserva fictícia |
| Pedido/reserva por API | Acesso específico, vendedor/papéis definidos, identidade de operação, estados de falha e pós-compra testados |
| Memória física paga | Recebedor/vendedor, amostra, preço total/frete, consentimento autoral, retenção, produção, suporte e reembolso definidos |
| Apoio iOS | Recebedor válido, produtos/canal submetidos e aceitos, catálogo real, transação e pós-pagamento verificados |
| Apoio Android | Enquadramento/canal aplicáveis confirmados, configuração e provas correspondentes; sem assumir exceção automaticamente |
| Apoio web | Processador aceita recebedor/finalidade; confirmação/reembolso testados; eventual link no app autorizado separadamente |

Este checklist define condições de execução; não dá por aprovada nenhuma rota. Compras de teste, cadastros, contratos, publicação e deploy em produção precisam da autorização correspondente; o desenvolvimento local independente pode continuar.

## 9. Testes e critérios de aceite

1. Apoiar abre pelo menu e mantém Hoje/Agenda/Momentos/Nós intactos.
2. Ausência de recebedor/configuração retorna indisponível e nenhuma opção cobravel.
3. Chamada direta não contorna a indisponibilidade escondendo apenas o botão.
4. Aprovação para outro país, storefront, canal ou modo não habilita o atual.
5. Configuração presente sem aprovação, ou aprovação sem configuração, permanece bloqueada.
6. Fixture de teste não pode causar efeito externo, lançamento financeiro ou uso em produção.
7. Dados simulados não são descritos como transação real; valores de teste não aparecem como catálogo real.
8. Cancelamento e retorno de navegador não confirmam pagamento/compra.
9. Notificações duplicadas, retries e duas ações concorrentes não duplicam cobrança/lançamento.
10. Estado pendente/incerto bloqueia repetição automática até conciliação.
11. Reembolso é confirmado por evidência e não retira funções.
12. Contribuição, endereço, surpresa e histórico privado não são visíveis ao parceiro, por ID, busca, cache, exportação ou push.
13. Logout/troca de conta não mantém o histórico privado do pagador anterior.
14. Fim do vínculo não transfere pedido/apoio ao novo casal; comprovante e suporte permanecem do comprador/pagador.
15. Nenhum dado de saúde/localização/conteúdo íntimo entra em ofertas, parâmetros afiliados ou analytics comercial.
16. PT-BR/EN-US, leitura de tela e texto ampliado preservam preço, estados, ações e gratuidade.
17. Suspensão corta novas operações, preservando pós-compra legítimo e conciliação.
18. Afiliado aprovado não é pré-requisito para usar os recursos gratuitos.

Registrar resultado, ambiente, versão e evidência. Renderizar uma tela ou passar um mock não fecha integração externa. Os testes que dependem de loja/provedor ficam explicitamente pendentes até o acesso real.

## 10. Entrega revisável

Entregar a seção Apoiar no código, navegação e idiomas; provas da rota indisponível; instruções de execução local; arquivos alterados; lista precisa de verificações executadas; e matriz de capacidades ainda desligadas. O [backlog](backlog.csv) organiza as fatias. O status da implementação real deve distinguir entregue, em andamento e dependência externa, sem marcar este plano como código concluído.
