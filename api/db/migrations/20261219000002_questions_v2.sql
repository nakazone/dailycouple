-- Onda 2 dos benchmarks (19/12/2026): mais perguntas e por categoria (Agapé, Lovewick),
-- respeitando a fase do casal, e "trocar pergunta" uma vez por dia (Agapé tem Skip).
-- Perguntas repetidas são a queixa que mais faz casais largarem Paired e Agapé.

alter table public.daily_questions add column category text not null default 'deep'
  check (category in ('distance', 'reunion', 'routine', 'future', 'fun', 'deep', 'memories'));

update public.daily_questions set category = v.c from (values (1, 'routine'), (2, 'distance'), (3, 'future'), (4, 'memories'), (5, 'reunion'), (6, 'routine'), (7, 'reunion'), (8, 'memories'), (9, 'routine'), (10, 'deep'), (11, 'distance'), (12, 'fun'), (13, 'fun'), (14, 'deep'), (15, 'deep'), (16, 'memories'), (17, 'distance'), (18, 'distance'), (19, 'deep'), (20, 'memories'), (21, 'memories'), (22, 'future'), (23, 'routine'), (24, 'distance'), (25, 'routine'), (26, 'routine'), (27, 'future'), (28, 'distance'), (29, 'reunion'), (30, 'distance'), (31, 'fun'), (32, 'distance'), (33, 'deep'), (34, 'fun'), (35, 'future'), (36, 'routine'), (37, 'future'), (38, 'future'), (39, 'memories'), (40, 'deep')) v(id, c) where public.daily_questions.id = v.id;

insert into public.daily_questions(id, text_pt, text_en, category) values
  (41, 'Qual horário do dia você mais sente minha falta?', 'What time of day do you miss me the most?', 'distance'),
  (42, 'Que objeto seu você queria que estivesse comigo agora?', 'Which of your things do you wish were with me right now?', 'distance'),
  (43, 'O que mais te ajuda quando a saudade aperta?', 'What helps you most when missing me gets hard?', 'distance'),
  (44, 'Qual ligação nossa você lembra até hoje?', 'Which of our calls do you still remember?', 'distance'),
  (45, 'Se você pudesse me mandar uma coisa pelo correio hoje, o que seria?', 'If you could mail me one thing today, what would it be?', 'distance'),
  (46, 'O que a distância te ensinou sobre nós?', 'What has the distance taught you about us?', 'distance'),
  (47, 'Que parte da minha rotina você queria conhecer melhor?', 'Which part of my routine would you like to know better?', 'distance'),
  (48, 'Qual mensagem minha você relê de vez em quando?', 'Which message of mine do you reread now and then?', 'distance'),
  (49, 'Como você gosta que eu te dê boa noite de longe?', 'How do you like me to say good night from afar?', 'distance'),
  (50, 'O que a gente podia fazer junto pela tela esta semana?', 'What could we do together over video this week?', 'distance'),
  (51, 'Qual fuso horário é mais difícil para nós e por quê?', 'Which part of our time difference is hardest and why?', 'distance'),
  (52, 'O que você faz quando quer se sentir perto de mim?', 'What do you do when you want to feel close to me?', 'distance'),
  (53, 'Que música a gente devia ouvir ao mesmo tempo hoje?', 'Which song should we listen to at the same time today?', 'distance'),
  (54, 'Qual foi o dia mais difícil longe de mim e o que te ajudou?', 'What was your hardest day apart and what helped?', 'distance'),
  (55, 'Que lugar da sua cidade você queria que eu conhecesse primeiro?', 'Which place in your city should I see first?', 'distance'),
  (56, 'O que você queria que eu soubesse sobre o seu dia sem você precisar contar?', 'What do you wish I knew about your day without you having to tell me?', 'distance'),
  (57, 'Como a gente pode deixar nossas chamadas mais gostosas?', 'How can we make our calls even better?', 'distance'),
  (58, 'Qual cheiro meu você lembra mais?', 'Which scent of mine do you remember most?', 'distance'),
  (59, 'Qual é a primeira coisa que você quer comer comigo no reencontro?', 'What is the first thing you want to eat with me when we meet?', 'reunion'),
  (60, 'Como você imagina o momento em que a gente se vê no aeroporto?', 'How do you picture the moment we see each other at the airport?', 'reunion'),
  (61, 'O que você quer que a gente não deixe de fazer na próxima visita?', 'What must we not miss on the next visit?', 'reunion'),
  (62, 'Qual é um dia perfeito e preguiçoso juntos para você?', 'What is a perfect lazy day together for you?', 'reunion'),
  (63, 'O que você quer me apresentar na próxima vez?', 'What do you want to introduce me to next time?', 'reunion'),
  (64, 'Que roupa você quer usar no nosso reencontro?', 'What do you want to wear when we meet again?', 'reunion'),
  (65, 'Qual foi a melhor despedida que a gente já teve?', 'What was the best goodbye we ever had?', 'reunion'),
  (66, 'Como a gente pode tornar a despedida menos dura da próxima vez?', 'How can we make the next goodbye a bit easier?', 'reunion'),
  (67, 'Que lugar novo a gente devia descobrir juntos na próxima visita?', 'Which new place should we discover together next visit?', 'reunion'),
  (68, 'O que você mais gosta de fazer comigo que não dá para fazer de longe?', 'What do you love doing with me that we cannot do from afar?', 'reunion'),
  (69, 'Qual é a sua lembrança favorita do primeiro dia de uma visita?', 'What is your favorite memory of the first day of a visit?', 'reunion'),
  (70, 'Que pequeno ritual a gente podia ter em todo reencontro?', 'What small ritual could we have every time we meet?', 'reunion'),
  (71, 'O que você quer que eu traga na mala para você?', 'What do you want me to pack for you?', 'reunion'),
  (72, 'Qual momento simples juntos você mais espera?', 'Which simple moment together are you looking forward to most?', 'reunion'),
  (73, 'Se a próxima visita tivesse um tema, qual seria?', 'If our next visit had a theme, what would it be?', 'reunion'),
  (74, 'Que comida da sua cidade eu ainda preciso provar?', 'Which food from your city do I still need to try?', 'reunion'),
  (75, 'Como você quer passar a última noite da próxima visita?', 'How do you want to spend the last night of our next visit?', 'reunion'),
  (76, 'O que você sente nos dias antes de a gente se ver?', 'How do you feel in the days before we meet?', 'reunion'),
  (77, 'Qual foi o melhor café ou chá que você tomou esta semana?', 'What was the best coffee or tea you had this week?', 'routine'),
  (78, 'O que está na sua lista de tarefas que eu poderia te ajudar a lembrar?', 'What on your to-do list could I help you remember?', 'routine'),
  (79, 'Qual parte da sua manhã é só sua?', 'Which part of your morning is just for you?', 'routine'),
  (80, 'O que você comeu hoje que valeu a pena?', 'What did you eat today that was worth it?', 'routine'),
  (81, 'Qual foi a conversa mais interessante que você teve hoje?', 'What was the most interesting conversation you had today?', 'routine'),
  (82, 'O que te deu energia hoje?', 'What gave you energy today?', 'routine'),
  (83, 'O que te cansou hoje?', 'What wore you out today?', 'routine'),
  (84, 'Que hábito novo você quer começar este mês?', 'Which new habit do you want to start this month?', 'routine'),
  (85, 'Qual é o seu momento favorito da semana?', 'What is your favorite moment of the week?', 'routine'),
  (86, 'O que você está esperando ansiosamente nos próximos dias?', 'What are you looking forward to in the next few days?', 'routine'),
  (87, 'Que mania sua eu ainda não conheço?', 'Which quirk of yours do I not know yet?', 'routine'),
  (88, 'Qual foi a última coisa que te fez rir alto?', 'What was the last thing that made you laugh out loud?', 'routine'),
  (89, 'O que você vê da sua janela agora?', 'What do you see from your window right now?', 'routine'),
  (90, 'Como está o tempo aí e como isso mudou seu dia?', 'What is the weather like there and how did it change your day?', 'routine'),
  (91, 'O que você queria ter tido tempo de fazer hoje?', 'What did you wish you had time for today?', 'routine'),
  (92, 'Qual é a sua comida de conforto desta semana?', 'What is your comfort food this week?', 'routine'),
  (93, 'Que pessoa cruzou o seu dia de um jeito bom?', 'Who crossed your day in a good way?', 'routine'),
  (94, 'Como seria nossa casa ideal?', 'What would our ideal home look like?', 'future'),
  (95, 'Em que cidade você gostaria de morar comigo?', 'Which city would you like to live in with me?', 'future'),
  (96, 'Que viagem grande a gente devia planejar para os próximos anos?', 'Which big trip should we plan for the coming years?', 'future'),
  (97, 'Que tradição de fim de ano você quer que a gente tenha?', 'Which year-end tradition would you like us to have?', 'future'),
  (98, 'O que você quer aprender junto comigo?', 'What would you like to learn together with me?', 'future'),
  (99, 'Como você imagina um domingo nosso quando a gente morar junto?', 'How do you picture our Sundays once we live together?', 'future'),
  (100, 'Qual meta sua eu posso ajudar a alcançar este ano?', 'Which goal of yours can I help you reach this year?', 'future'),
  (101, 'Que bicho de estimação a gente teria?', 'Which pet would we have?', 'future'),
  (102, 'O que precisa acontecer para a gente diminuir a distância?', 'What needs to happen for us to close the distance?', 'future'),
  (103, 'Que festa você quer que a gente dê um dia?', 'What kind of party would you like us to throw someday?', 'future'),
  (104, 'O que você quer que a gente esteja comemorando daqui a um ano?', 'What do you want us to be celebrating a year from now?', 'future'),
  (105, 'Como a gente vai dividir as tarefas de casa um dia?', 'How will we share chores one day?', 'future'),
  (106, 'Que projeto você queria que a gente fizesse juntos?', 'Which project would you like us to do together?', 'future'),
  (107, 'Qual país a gente devia conhecer antes de qualquer outro?', 'Which country should we visit before any other?', 'future'),
  (108, 'Que tipo de velhinhos você acha que a gente vai ser?', 'What kind of old couple do you think we will be?', 'future'),
  (109, 'Se a gente fosse uma dupla de filme, qual seria?', 'If we were a movie duo, which one would we be?', 'fun'),
  (110, 'Qual seria o nome da nossa banda?', 'What would our band be called?', 'fun'),
  (111, 'Que superpoder ajudaria mais o nosso namoro?', 'Which superpower would help our relationship most?', 'fun'),
  (112, 'Qual emoji descreve você hoje?', 'Which emoji describes you today?', 'fun'),
  (113, 'Se você pudesse me teletransportar por uma hora, para onde a gente iria?', 'If you could teleport me for one hour, where would we go?', 'fun'),
  (114, 'Qual seria o prato principal do nosso restaurante?', 'What would be the main dish at our restaurant?', 'fun'),
  (115, 'Que reality show a gente ganharia juntos?', 'Which reality show would we win together?', 'fun'),
  (116, 'Qual é a coisa mais boba que te faz lembrar de mim?', 'What is the silliest thing that reminds you of me?', 'fun'),
  (117, 'Se nosso namoro fosse uma estação de rádio, que música tocaria agora?', 'If our relationship were a radio station, what would be playing now?', 'fun'),
  (118, 'Qual apelido novo você me daria hoje?', 'Which new nickname would you give me today?', 'fun'),
  (119, 'Que animal você acha que eu seria?', 'Which animal do you think I would be?', 'fun'),
  (120, 'Qual seria o título do filme da nossa história?', 'What would the movie of our story be called?', 'fun'),
  (121, 'Se a gente abrisse uma loja juntos, o que venderia?', 'If we opened a shop together, what would we sell?', 'fun'),
  (122, 'Qual é o seu talento escondido mais inútil?', 'What is your most useless hidden talent?', 'fun'),
  (123, 'Que jogo a gente devia jogar na próxima chamada?', 'Which game should we play on our next call?', 'fun'),
  (124, 'Se você pudesse escolher meu almoço de amanhã, o que seria?', 'If you could pick my lunch tomorrow, what would it be?', 'fun'),
  (125, 'Qual personagem de série mais parece comigo?', 'Which TV character is most like me?', 'fun'),
  (126, 'Quando você se sente mais amado(a) por mim?', 'When do you feel most loved by me?', 'deep'),
  (127, 'O que você ainda tem receio de me pedir?', 'What are you still a little shy to ask me?', 'deep'),
  (128, 'Que parte de você você acha que eu ainda não conheço?', 'Which part of you do you think I have not met yet?', 'deep'),
  (129, 'Como você prefere que a gente resolva um desentendimento a distância?', 'How do you prefer we work through a disagreement from afar?', 'deep'),
  (130, 'O que te faz confiar em mim?', 'What makes you trust me?', 'deep'),
  (131, 'Que medo sobre nós você queria dividir comigo?', 'What fear about us would you like to share with me?', 'deep'),
  (132, 'O que você admira em como eu lido com a distância?', 'What do you admire about how I handle the distance?', 'deep'),
  (133, 'Qual foi um momento em que você se sentiu muito orgulhoso(a) de mim?', 'When did you feel really proud of me?', 'deep'),
  (134, 'O que você precisa de mim quando está triste?', 'What do you need from me when you are sad?', 'deep'),
  (135, 'Que palavra resume o que eu sou para você?', 'Which word sums up what I am to you?', 'deep'),
  (136, 'O que mudou em você desde que a gente começou?', 'What has changed in you since we started?', 'deep'),
  (137, 'Que pedido de desculpas você ainda queria me fazer?', 'Is there an apology you still want to make to me?', 'deep'),
  (138, 'O que você quer que eu nunca esqueça sobre você?', 'What do you want me to never forget about you?', 'deep'),
  (139, 'Como você sabe que está tudo bem entre nós?', 'How do you know things are good between us?', 'deep'),
  (140, 'O que você gostaria que eu perguntasse mais vezes?', 'What would you like me to ask you more often?', 'deep'),
  (141, 'Qual é a sua linguagem do amor favorita para receber?', 'Which way of being loved do you like receiving most?', 'deep'),
  (142, 'Que conversa a gente vem adiando?', 'Which conversation have we been putting off?', 'deep'),
  (143, 'Qual foi a primeira vez que você pensou que a gente ia dar certo?', 'When did you first think we would work out?', 'memories'),
  (144, 'O que você lembra da primeira vez que a gente se falou?', 'What do you remember about the first time we talked?', 'memories'),
  (145, 'Qual foto nossa você mais gosta e por quê?', 'Which photo of us do you like most and why?', 'memories'),
  (146, 'Qual foi o nosso encontro mais inesperado?', 'What was our most unexpected date?', 'memories'),
  (147, 'Que lugar já virou nosso?', 'Which place has already become ours?', 'memories'),
  (148, 'Qual presente meu você mais guarda com carinho?', 'Which gift from me do you treasure most?', 'memories'),
  (149, 'O que você lembra do nosso primeiro beijo?', 'What do you remember about our first kiss?', 'memories'),
  (150, 'Qual foi a maior aventura que a gente já viveu?', 'What was the biggest adventure we have had?', 'memories'),
  (151, 'Que mensagem minha mudou o seu dia?', 'Which message of mine changed your day?', 'memories'),
  (152, 'Qual foi a nossa melhor refeição juntos?', 'What was our best meal together?', 'memories'),
  (153, 'Que música marcou o começo da gente?', 'Which song marked our beginning?', 'memories'),
  (154, 'Qual foi o dia em que você mais riu comigo?', 'On which day did you laugh with me the most?', 'memories'),
  (155, 'O que você lembra da nossa primeira chamada de vídeo?', 'What do you remember about our first video call?', 'memories'),
  (156, 'Que pequeno gesto meu você nunca esqueceu?', 'Which small gesture of mine have you never forgotten?', 'memories')
on conflict (id) do update set text_pt = excluded.text_pt, text_en = excluded.text_en, category = excluded.category;

-- Ordem própria de cada casal, sem repetir até passar por todas. Quem não está a distância
-- (fase "juntos" ou "em visita") não recebe perguntas sobre a distância.
create or replace function public.dc_question_for(p_space uuid, p_day date) returns integer
language sql stable security definer set search_path = public, pg_temp as $$
  with pool as (
    select q.id from public.daily_questions q
    where q.category <> 'distance'
       or coalesce((select s.phase from public.couple_spaces s where s.id = p_space), 'apart') = 'apart'),
  n as (select count(*) as c from pool)
  select p.id from pool p
  order by md5(p_space::text || ':' || ((p_day - date '2026-01-01') / (select c from n))::text || ':' || p.id)
  offset ((p_day - date '2026-01-01') % (select c from n)) limit 1
$$;

-- Troca do dia: vale para os dois e só antes de alguém responder.
create table public.question_skips (
  space_id uuid not null references public.couple_spaces(id),
  day date not null,
  question_id integer not null references public.daily_questions(id),
  skipped_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  primary key (space_id, day)
);
alter table public.question_skips enable row level security;
revoke all on public.question_skips from public, authenticated;

create or replace function public.dc_question_id(p_space uuid, p_day date) returns integer
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select question_id from public.question_answers where space_id = p_space and day = p_day limit 1),
                  (select question_id from public.question_skips where space_id = p_space and day = p_day),
                  public.dc_question_for(p_space, p_day))
$$;

create or replace function public.dc_question_json(p_space uuid, p_day date, p_uid uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  with q as (select * from public.daily_questions where id = public.dc_question_id(p_space, p_day)),
  mine as (select body, created_at from public.question_answers where space_id = p_space and day = p_day and user_id = p_uid),
  other as (select body, created_at from public.question_answers where space_id = p_space and day = p_day and user_id <> p_uid)
  select jsonb_build_object('day', p_day, 'question_id', q.id, 'text_pt', q.text_pt, 'text_en', q.text_en, 'category', q.category,
    'mine', (select jsonb_build_object('body', body, 'at', created_at) from mine),
    'partner_answered', exists (select 1 from other),
    'partner', case when exists (select 1 from mine) then (select jsonb_build_object('body', body, 'at', created_at) from other) end,
    'can_skip', not exists (select 1 from public.question_answers where space_id = p_space and day = p_day)
                and not exists (select 1 from public.question_skips where space_id = p_space and day = p_day),
    'replies', case when exists (select 1 from mine) and exists (select 1 from other) then
      coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'mine', r.user_id = p_uid, 'body', r.body, 'at', r.created_at)
                                 order by r.created_at)
                from public.question_replies r where r.space_id = p_space and r.day = p_day), '[]'::jsonb)
      else '[]'::jsonb end)
  from q
$$;

create or replace function public.answer_question(p_day date, p_body text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  v_space uuid := public.dc_active_space_of(v_uid);
  v_day date;
  v_body text := public.dc_clean_text(coalesce(p_body, ''));
begin
  if v_space is null then raise exception using errcode = 'P0001', message = 'dc:not_bonded'; end if;
  v_day := public.dc_question_day(v_space);
  if p_day is null or p_day not in (v_day, v_day - 1) then return jsonb_build_object('status', 'day_closed'); end if;
  if char_length(v_body) = 0 then raise exception using errcode = 'P0001', message = 'dc:empty_answer'; end if;
  if char_length(v_body) > 500 then raise exception using errcode = 'P0001', message = 'dc:text_too_long'; end if;
  insert into public.question_answers(space_id, day, question_id, user_id, body)
  values (v_space, p_day, public.dc_question_id(v_space, p_day), v_uid, v_body)
  on conflict (space_id, day, user_id) do nothing;
  if found then
    perform public.dc_enqueue_notification(public.dc_other_member(v_space, v_uid), v_space, 'question',
      md5(v_space::text || p_day::text || v_uid::text)::uuid, null, now(), now() + interval '24 hours');
  end if;
  return jsonb_build_object('status', 'ok', 'question', public.dc_question_json(v_space, p_day, v_uid));
end $$;

-- Troca a pergunta de hoje por outra da mesma fase, que o casal ainda não respondeu.
create or replace function public.skip_question(p_day date) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  v_space uuid := public.dc_active_space_of(v_uid);
  v_day date;
  v_current integer;
  v_next integer;
begin
  if v_space is null then return jsonb_build_object('status', 'bond_not_active'); end if;
  v_day := public.dc_question_day(v_space);
  if p_day is null or p_day not in (v_day, v_day - 1) then return jsonb_build_object('status', 'day_closed'); end if;
  perform 1 from public.couple_spaces where id = v_space for update;
  if exists (select 1 from public.question_answers where space_id = v_space and day = p_day)
     or exists (select 1 from public.question_skips where space_id = v_space and day = p_day) then
    return jsonb_build_object('status', 'not_allowed', 'question', public.dc_question_json(v_space, p_day, v_uid));
  end if;
  v_current := public.dc_question_id(v_space, p_day);
  select q.id into v_next from public.daily_questions q
   where q.id <> v_current
     and (q.category <> 'distance' or coalesce((select s.phase from public.couple_spaces s where s.id = v_space), 'apart') = 'apart')
     and not exists (select 1 from public.question_answers a where a.space_id = v_space and a.question_id = q.id)
   order by md5(v_space::text || p_day::text || q.id) limit 1;
  if v_next is null then
    return jsonb_build_object('status', 'not_allowed', 'question', public.dc_question_json(v_space, p_day, v_uid));
  end if;
  insert into public.question_skips(space_id, day, question_id, skipped_by) values (v_space, p_day, v_next, v_uid);
  return jsonb_build_object('status', 'ok', 'question', public.dc_question_json(v_space, p_day, v_uid));
end $$;
revoke execute on function public.skip_question(date) from public;
grant execute on function public.skip_question(date) to authenticated;
