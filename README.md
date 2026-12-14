# DailyCouple

App móvel (iOS e Android) para casais compartilharem um pequeno momento do dia e
combinarem o próximo tempo juntos. Base: *DailyCouple - Especificação do produto v1.0*
(14/12/2026).

Este repositório começa pela **E0 (fundação)** e pela **E1 (primeira troca)** da seção 12:
conta, convite com confirmação dos dois, nota/foto, reação de carinho, histórico e
encerramento do vínculo.

## Stack (proposta para D02)

| Parte | Escolha | Por quê |
|---|---|---|
| App | Expo SDK 58 + React Native + TypeScript, Expo Router | Um código para iOS e Android (AC01: casais com sistemas diferentes); câmera/galeria, armazenamento seguro e push prontos |
| Backend | Supabase: Postgres, Auth (e-mail + código), Storage privado | Regras de concorrência da seção 7 viram transações SQL com bloqueio e índices únicos; RLS faz a autorização por linha; sem verificador de credenciais próprio (RF01) |
| Datas e fusos | Luxon + `Intl` | Fusos IANA, detecção de horário inexistente/repetido (AC13) |
| Idiomas | i18next, PT-BR e EN-US completos | Seção 10 e D05 |
| Testes | Vitest; banco testado em Postgres real | Os cenários de aceite rodam contra as funções SQL de verdade |

A D02 continua aberta na spec ("selecionar com quem implementará"). Trocar o backend
exigiria reescrever `supabase/` e `mobile/src/lib/api.ts`; o resto do app não depende dele.

## Estrutura

```
supabase/
  migrations/20261214000001_e1_first_exchange.sql   esquema, RLS e RPCs da E1
  tests/e1.test.js                                  AC01-AC10 no nível do banco (18 testes)
  tests/supabase-stub.sql                           imita auth/storage do Supabase num Postgres comum
mobile/
  src/app/            telas (Expo Router): S01-S09, S13-S15; S10 com aviso de E2
  src/lib/            regras puras: time.ts, outbox.ts (fila de envio), reactions.ts, text.ts
  src/state/          sessão/vínculo, fila e reações
  src/components/     botões, campos, dois horários, assinatura do casal, cartão de momento
  test/               fusos, fila, reações, textos e paridade PT/EN (22 testes)
```

## Como rodar

### Banco (testes locais, sem Supabase)
Precisa de Postgres 15+ rodando com usuário `postgres` / senha `postgres` em localhost
(ou defina `DC_TEST_URL` e `DC_TEST_ADMIN_URL`).
```
cd supabase && npm install && npm test
```

### Supabase de verdade
1. Crie um projeto e aplique a migração: `supabase link` e `supabase db push` (CLI), ou cole o SQL no editor.
2. Auth > Providers > Email: ative, e em *Email templates* troque o link mágico por `{{ .Token }}` para o app receber um **código**.
3. O bucket privado `moments` é criado pela migração.

### App
```
cd mobile
cp .env.example .env    # preencha URL e chave anon do Supabase
npm install
npm test && npm run typecheck
npx expo start          # Expo Go ou development build
```
Imagens de fontes, SVG e seletor de fotos funcionam no Expo Go. O link de convite usa o
esquema `dailycouple://pairing/join?t=...`; links universais (https) dependem de um domínio.

## O que a E1 já cobre

| Requisito | Onde |
|---|---|
| RF01 conta, perfil, fuso IANA, nome normalizado | `save_profile`, `sign-in.tsx`, `profile-setup.tsx` |
| RF02 convite 48 h, claim 15 min, confirmação do emissor, ativação indivisível, limite de tentativas, convites cruzados | `create_invite`, `claim_invite`, `confirm_pairing` (bloqueio em ordem fixa + índices únicos) |
| RF03 publicar idempotente, sem ressurreição, sem retarget, foto privada verificada antes de anexar | `publish_moment`, `delete_moment`, `register_media`, `lib/outbox.ts` |
| RF04 reação como estado desejado + versão de base | `set_reaction`, `lib/reactions.ts` |
| RF05 dois horários com "amanhã/ontem" | `lib/time.ts`, `DualClock.tsx` |
| RF07 Memórias por cursor sem repetir itens | `list_moments`, `memories.tsx` |
| RF09 encerrar vínculo, arquivo autoral como regra de leitura | `end_space`, políticas RLS |
| Seção 5 tokens visuais, 48x48, Manrope | `theme.ts`, `components/ui.tsx` |

Não foi executado em aparelho ou simulador ainda: o bundle Android compila (`expo export`),
os tipos passam e os 40 testes passam.

## Próximos passos

**Fechar a E0**
- Criar o projeto Supabase de desenvolvimento e dois usuários de teste.
- Provar câmera/galeria, e-mail com código, fusos e push nos dois sistemas (D02).
- Seletor pesquisável de fusos IANA (hoje é um campo de texto validado).
- Limite por origem (IP) no pareamento, além do limite por conta que já existe.
- Job de limpeza: uploads não publicados em 24 h e objetos de momentos excluídos.

**E2 - Tempo juntos**: tabelas `plans`/`plan_revisions`/`plan_responses`, aceite por revisão,
remarcação mantendo o acordo vigente, visita só com data, validação no servidor de horário
inexistente/repetido e antecedência de 5 min (AC11-AC18). `resolveWallTime` já existe no app.

**E3 - Continuidade**: avisos e lembretes (30 min antes, silêncio 22h-8h), exportação
autoral, exclusão da conta, retenção da seção 9.

**Decisões ainda abertas**: D01 (assinatura dos nomes para qualquer casal; o app usa o
fallback em texto + símbolo), D02 (stack), D03 (limites), D05 (revisão das strings).
