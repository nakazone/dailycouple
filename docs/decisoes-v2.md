# Decisões registradas: especificação V2 (16/12/2026)

1. **Arquitetura mantida.** A V2 sugere Supabase; seguimos com Railway Postgres + Better Auth + API Hono,
   como a própria especificação permite "mediante decisão registrada". As regras continuam em funções
   do banco (security definer), executadas com o papel `authenticated` e `auth.uid()`.
2. **Integrações externas não são simuladas.** Spotify, Trakt, TMDB, Google Agenda/Fotos, Instagram,
   GymRats, Strava, Saúde, Mapas e Meet aparecem como "Não configurada" (`GET /v1/integrations`).
   Enquanto isso, há o caminho manual: link de música, título e episódios digitados, rituais.
   Ativar uma integração real exige credenciais do provedor e aprovação dos apps (OAuth, revisão).
3. **Localização só em primeiro plano.** Check-in (15, 30 ou 60 min de validade) e sessão temporária
   (30 a 240 min) que envia a cada 30 s com a tela aberta. Envio em segundo plano exige app nativo
   (build de desenvolvimento), não cabe no app web nem no Expo Go.
4. **XP não é moeda.** 10 XP por ocorrência compartilhada concluída, limite de 3 por dia no fuso fixo
   da política do casal, estorno ao desfazer, sem ranking e sem compra. Recompensas são acordos.
5. **Avisos genéricos.** Categorias novas (`action`, `gift`, `letter`) usam texto genérico, sem
   conteúdo, e revalidam o objeto antes do envio. Surpresa e carta nunca vazam antes da revelação.
6. **Tudo grátis (Naka, 17/12/2026).** Não há planos de assinatura, preços, paywall nem compras.
   Nenhuma tela ou regra de cobrança deve ser criada.

- 18/12/2026: Google Fotos e Google Meet não serão integrados (casais já compartilham fotos e usam WhatsApp/FaceTime). Saíram da lista de integrações. O mapa da localização é embutido (OpenFreeMap, sem chave).
