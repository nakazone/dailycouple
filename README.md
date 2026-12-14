# DailyCouple

App móvel (iOS e Android) para casais compartilharem um pequeno momento do dia e
combinarem o próximo tempo juntos. Base: *DailyCouple - Especificação do produto v1.0*
(14/12/2026).

Este repositório começa pela **E0 (fundação)** e pela **E1 (primeira troca)** da seção 12:
conta, convite com confirmação dos dois, nota/foto, reação de carinho, histórico e
encerramento do vínculo.

## Stack

| Parte | Onde roda | O quê |
|---|---|---|
| App (`mobile/`) | iOS e Android | Expo SDK 58 + React Native + TypeScript, Expo Router, i18next (PT-BR e EN-US) |
| API (`api/`) | **Railway** | Node 22 + Hono. Login por e-mail com código via Better Auth (sem verificador próprio, RF01). Aplica as migrações no deploy |
| Banco | **Railway** Postgres | As regras de concorrência da seção 7 são funções SQL com bloqueio e índices únicos; a API roda cada chamada como a pessoa (RLS) |
| Fotos | **Railway** Bucket (S3) | Bucket privado; upload e leitura só por URL assinada curta, emitida depois de checar a permissão atual |
| Site (`web/`) | **Vercel** | Página inicial e link de convite `https://.../j/<token>` que abre o app; arquivos de links universais |
| Código e CI | **GitHub** | Testes da API (com Postgres) e do app em cada push |
| E-mail | Resend | Envio do código de acesso |

## Estrutura

```
api/
  db/migrations/      platform.sql (papel e auth.uid) + e1_first_exchange.sql (esquema, RLS, funções)
  db/tests/           AC01-AC10 no nível do banco (18 testes)
  src/                app.ts (rotas), auth.ts, storage.ts, email.ts, migrate.ts, server.ts
  test/app.test.ts    ponta a ponta com Better Auth real e Postgres (4 testes)
  railway.json
mobile/
  src/app/            telas (Expo Router): S01-S09, S13-S15; S10 com aviso de E2
  src/lib/            http.ts e api.ts (cliente), time.ts, outbox.ts (fila), reactions.ts, text.ts
  src/state/          sessão/vínculo, fila e reações
  test/               fusos, fila, reações, textos e paridade PT/EN (22 testes)
web/                  site estático + vercel.json
```

## Como rodar localmente

API e banco (precisa de Postgres; os testes usam `postgres`/`postgres` em localhost):
```
cd api && npm install && npm test
cp .env.example .env   # preencha; sem RESEND_API_KEY o código de acesso aparece no log
npm run dev
```

App:
```
cd mobile && cp .env.example .env && npm install
npm test && npm run typecheck
npx expo start
```

## Deploy

**Railway** (um projeto com três peças):
1. *New Project > Deploy from GitHub repo* com este repositório; no serviço, *Root Directory* = `api`.
2. Adicione **Postgres** e um **Bucket** ao projeto.
3. Variáveis do serviço da API: `DATABASE_URL=${{Postgres.DATABASE_URL}}`, `BETTER_AUTH_SECRET` (gere com `openssl rand -base64 32`),
   `BETTER_AUTH_URL` (domínio público do serviço), `RESEND_API_KEY`, `EMAIL_FROM`, e `S3_ENDPOINT`, `S3_BUCKET`,
   `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_REGION` com as credenciais do bucket.
4. Gere um domínio público para o serviço. O deploy aplica as migrações sozinho; `/health` responde `{"ok":true}`.

**Vercel**: importe o repositório com *Root Directory* = `web` (sem build). Antes dos links universais funcionarem,
troque `APPLE_TEAM_ID` e `ANDROID_SHA256_FINGERPRINT` em `web/.well-known/`.

**App**: `EXPO_PUBLIC_API_URL` = domínio da API no Railway; `EXPO_PUBLIC_WEB_URL` = domínio da Vercel.

## O que a E1 já cobre

| Requisito | Onde |
|---|---|
| RF01 conta (e-mail + código), perfil, fuso IANA, nome normalizado | Better Auth, `save_profile`, `sign-in.tsx`, `profile-setup.tsx` |
| RF02 convite 48 h, claim 15 min, confirmação do emissor, ativação indivisível, limite por conta e por IP, convites cruzados | `create_invite`, `claim_invite`, `confirm_pairing` (bloqueio em ordem fixa + índices únicos), `app.ts` |
| RF03 publicar idempotente, sem ressurreição, sem retarget, foto conferida no bucket antes de anexar | `publish_moment`, `delete_moment`, `/v1/media*`, `lib/outbox.ts` |
| RF04 reação como estado desejado + versão de base | `set_reaction`, `lib/reactions.ts` |
| RF05 dois horários com "amanhã/ontem" | `lib/time.ts`, `DualClock.tsx` |
| RF07 Memórias por cursor sem repetir itens | `list_moments`, `memories.tsx` |
| RF09 encerrar vínculo, arquivo autoral como regra de leitura | `end_space`, políticas RLS |
| Seção 5 tokens visuais, 48x48, Manrope | `theme.ts`, `components/ui.tsx` |

Ainda não rodou em aparelho nem no Railway: os bundles iOS e Android compilam (`expo export`),
os tipos passam e os 44 testes passam (18 do banco, 4 da API, 22 do app).

## Próximos passos

**Fechar a E0**
- Subir API, Postgres e Bucket no Railway e o site na Vercel; testar com duas contas reais.
- Provar câmera/galeria, e-mail com código, fusos e push nos dois sistemas (D02).
- Seletor pesquisável de fusos IANA (hoje é um campo de texto validado).
- O limite por IP está em memória (uma instância). Com mais réplicas, mover para o Postgres.
- Job de limpeza: uploads não publicados em 24 h e objetos de momentos excluídos.

**E2 - Tempo juntos**: tabelas `plans`/`plan_revisions`/`plan_responses`, aceite por revisão,
remarcação mantendo o acordo vigente, visita só com data, validação no servidor de horário
inexistente/repetido e antecedência de 5 min (AC11-AC18). `resolveWallTime` já existe no app.

**E3 - Continuidade**: avisos e lembretes (30 min antes, silêncio 22h-8h), exportação
autoral, exclusão da conta, retenção da seção 9.

**Decisões ainda abertas**: D01 (assinatura dos nomes para qualquer casal; o app usa o
fallback em texto + símbolo), D03 (limites), D05 (revisão das strings).
