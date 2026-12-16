-- Hábito leve (benchmark, itens 6-8): status de um toque, pergunta do dia e recap do mês.
-- Sem sequências, moedas ou nada pago. Conteúdo só para o vínculo ativo (RF09).

-- ---------------------------------------------------------------------------
-- Status rápido: um por pessoa, some sozinho depois de 12 h.
-- ---------------------------------------------------------------------------
create table public.member_status (
  user_id uuid primary key references public.profiles(id),
  space_id uuid not null references public.couple_spaces(id),
  status_key text not null check (status_key in
    ('home', 'awake', 'sleeping', 'working', 'out', 'busy', 'free', 'missing_you', 'love')),
  set_id uuid not null default gen_random_uuid(),
  set_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create or replace function public.dc_status_json(s public.member_status) returns jsonb
language sql stable as $$
  select case when s.user_id is null or s.expires_at <= now() then null
              else jsonb_build_object('key', s.status_key, 'set_at', s.set_at, 'expires_at', s.expires_at) end
$$;

create or replace function public.set_status(p_key text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  v_space uuid := public.dc_active_space_of(v_uid);
  s public.member_status;
begin
  if v_space is null then raise exception using errcode = 'P0001', message = 'dc:not_bonded'; end if;
  if p_key is null then
    delete from public.member_status where user_id = v_uid;
    return jsonb_build_object('status', 'ok', 'mine', null);
  end if;
  if p_key not in ('home', 'awake', 'sleeping', 'working', 'out', 'busy', 'free', 'missing_you', 'love') then
    raise exception using errcode = 'P0001', message = 'dc:invalid_status';
  end if;
  insert into public.member_status(user_id, space_id, status_key, set_id, set_at, expires_at)
  values (v_uid, v_space, p_key, gen_random_uuid(), now(), now() + interval '12 hours')
  on conflict (user_id) do update set space_id = excluded.space_id, status_key = excluded.status_key,
    set_id = excluded.set_id, set_at = excluded.set_at, expires_at = excluded.expires_at
  returning * into s;
  -- Aviso ao par, no máximo um a cada 30 min para não virar ruído.
  if not exists (select 1 from public.notification_intents
                  where recipient_id = public.dc_other_member(v_space, v_uid) and category = 'status'
                    and created_at > now() - interval '30 minutes') then
    perform public.dc_enqueue_notification(public.dc_other_member(v_space, v_uid), v_space, 'status', s.set_id, null,
      now(), now() + interval '3 hours');
  end if;
  return jsonb_build_object('status', 'ok', 'mine', public.dc_status_json(s));
end $$;

create or replace function public.couple_status() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'mine', (select public.dc_status_json(s) from public.member_status s
             where s.user_id = auth.uid() and s.space_id = public.dc_active_space_of(auth.uid())),
    'partner', (select public.dc_status_json(s) from public.member_status s
                where s.user_id = public.dc_partner_of(auth.uid()) and s.space_id = public.dc_active_space_of(auth.uid())))
$$;

-- ---------------------------------------------------------------------------
-- Pergunta do dia: a resposta do par só aparece depois que você responde.
-- O dia vira à meia-noite no fuso de quem criou o espaço, igual para os dois.
-- ---------------------------------------------------------------------------
create table public.daily_questions (
  id integer primary key,
  text_pt text not null,
  text_en text not null
);
insert into public.daily_questions(id, text_pt, text_en) values
  (1, 'Qual foi a melhor parte do seu dia até agora?', 'What has been the best part of your day so far?'),
  (2, 'O que você queria que a gente estivesse fazendo juntos agora?', 'What do you wish we were doing together right now?'),
  (3, 'Qual lugar você quer conhecer comigo?', 'Which place do you want to visit with me?'),
  (4, 'Que música te faz lembrar de mim?', 'Which song reminds you of me?'),
  (5, 'Qual é a primeira coisa que você quer fazer quando a gente se encontrar?', 'What is the first thing you want to do when we meet?'),
  (6, 'O que te fez sorrir hoje?', 'What made you smile today?'),
  (7, 'Qual comida você quer dividir comigo na próxima vez?', 'Which food do you want to share with me next time?'),
  (8, 'Uma lembrança nossa que você revisita sempre:', 'A memory of us you keep coming back to:'),
  (9, 'O que você aprendeu esta semana?', 'What did you learn this week?'),
  (10, 'Como eu posso te apoiar melhor nesta semana?', 'How can I support you better this week?'),
  (11, 'Qual é um pequeno hábito meu de que você sente falta?', 'What is a small habit of mine that you miss?'),
  (12, 'Se a gente tivesse um dia inteiro juntos amanhã, como seria?', 'If we had a whole day together tomorrow, what would it look like?'),
  (13, 'Que filme ou série a gente devia assistir juntos?', 'Which movie or show should we watch together?'),
  (14, 'O que está te deixando ansioso(a) ultimamente?', 'What has been on your mind lately?'),
  (15, 'Qual é um sonho que você ainda não me contou?', 'What is a dream you have not told me about yet?'),
  (16, 'Qual foi o momento mais engraçado entre nós?', 'What was the funniest moment between us?'),
  (17, 'O que você mais gosta na nossa rotina a distância?', 'What do you like most about our long-distance routine?'),
  (18, 'O que a gente pode fazer para se sentir mais perto nesta semana?', 'What can we do to feel closer this week?'),
  (19, 'Qual cheiro ou som te lembra de casa?', 'Which smell or sound reminds you of home?'),
  (20, 'Que conselho você daria para nós de um ano atrás?', 'What advice would you give us from a year ago?'),
  (21, 'Qual é a sua lembrança favorita da nossa última visita?', 'What is your favorite memory from our last visit?'),
  (22, 'Que tradição você quer que a gente crie?', 'Which tradition would you like us to start?'),
  (23, 'O que você está lendo, ouvindo ou vendo agora?', 'What are you reading, listening to, or watching now?'),
  (24, 'Qual parte do seu dia você queria que eu visse?', 'Which part of your day do you wish I could see?'),
  (25, 'Como foi seu sono esta noite?', 'How did you sleep last night?'),
  (26, 'Que pequena vitória você teve hoje?', 'What small win did you have today?'),
  (27, 'Onde você se imagina com a gente daqui a cinco anos?', 'Where do you picture us in five years?'),
  (28, 'Qual é a sua forma favorita de receber carinho a distância?', 'What is your favorite way to feel cared for from afar?'),
  (29, 'O que você quer me mostrar na sua cidade?', 'What do you want to show me in your city?'),
  (30, 'Qual foi a última coisa que te fez pensar em mim?', 'What was the last thing that made you think of me?'),
  (31, 'Se a gente cozinhasse juntos hoje, o que seria?', 'If we cooked together today, what would we make?'),
  (32, 'Que mensagem você queria receber de mim agora?', 'What message would you like to get from me right now?'),
  (33, 'O que te deixa orgulhoso(a) de nós?', 'What makes you proud of us?'),
  (34, 'Qual estação do ano combina mais com a gente?', 'Which season suits us best?'),
  (35, 'Que viagem curta a gente podia planejar?', 'Which short trip could we plan?'),
  (36, 'Que três palavras descrevem sua semana?', 'Which three words describe your week?'),
  (37, 'O que você faria se a gente morasse na mesma cidade?', 'What would you do if we lived in the same city?'),
  (38, 'Qual é uma coisa nova que você quer tentar comigo?', 'What is something new you want to try with me?'),
  (39, 'Qual foi a melhor conversa que a gente já teve?', 'What was the best conversation we ever had?'),
  (40, 'O que você precisa ouvir de mim hoje?', 'What do you need to hear from me today?')
on conflict (id) do update set text_pt = excluded.text_pt, text_en = excluded.text_en;

create table public.question_answers (
  space_id uuid not null references public.couple_spaces(id),
  day date not null,
  question_id integer not null references public.daily_questions(id),
  user_id uuid not null references public.profiles(id),
  body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now(),
  primary key (space_id, day, user_id)
);

create or replace function public.dc_question_day(p_space uuid) returns date
language sql stable security definer set search_path = public, pg_temp as $$
  select (now() at time zone p.time_zone)::date
  from public.couple_spaces s join public.profiles p on p.id = s.created_by where s.id = p_space
$$;

create or replace function public.dc_question_for(p_space uuid, p_day date) returns integer
language sql stable security definer set search_path = public, pg_temp as $$
  -- Ordem própria de cada casal, sem repetir até passar por todas.
  select q.id from public.daily_questions q
  order by md5(p_space::text || ':' || ((p_day - date '2026-01-01') / (select count(*) from public.daily_questions))::text || ':' || q.id)
  offset ((p_day - date '2026-01-01') % (select count(*) from public.daily_questions)) limit 1
$$;

create or replace function public.dc_question_json(p_space uuid, p_day date, p_uid uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  with q as (select * from public.daily_questions
             where id = coalesce((select question_id from public.question_answers where space_id = p_space and day = p_day limit 1),
                                 public.dc_question_for(p_space, p_day))),
  mine as (select body, created_at from public.question_answers where space_id = p_space and day = p_day and user_id = p_uid),
  other as (select body, created_at from public.question_answers where space_id = p_space and day = p_day and user_id <> p_uid)
  select jsonb_build_object('day', p_day, 'question_id', q.id, 'text_pt', q.text_pt, 'text_en', q.text_en,
    'mine', (select jsonb_build_object('body', body, 'at', created_at) from mine),
    'partner_answered', exists (select 1 from other),
    'partner', case when exists (select 1 from mine) then (select jsonb_build_object('body', body, 'at', created_at) from other) end)
  from q
$$;

create or replace function public.today_question() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  v_space uuid := public.dc_active_space_of(v_uid);
begin
  if v_space is null then return null; end if;
  return public.dc_question_json(v_space, public.dc_question_day(v_space), v_uid);
end $$;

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
  -- Aceita o dia atual e o anterior (quem está atrás no fuso ainda pode responder).
  if p_day is null or p_day not in (v_day, v_day - 1) then return jsonb_build_object('status', 'day_closed'); end if;
  if char_length(v_body) = 0 then raise exception using errcode = 'P0001', message = 'dc:empty_answer'; end if;
  if char_length(v_body) > 500 then raise exception using errcode = 'P0001', message = 'dc:text_too_long'; end if;
  insert into public.question_answers(space_id, day, question_id, user_id, body)
  values (v_space, p_day,
          coalesce((select question_id from public.question_answers where space_id = v_space and day = p_day limit 1),
                   public.dc_question_for(v_space, p_day)),
          v_uid, v_body)
  on conflict (space_id, day, user_id) do nothing;
  if found then
    perform public.dc_enqueue_notification(public.dc_other_member(v_space, v_uid), v_space, 'question',
      md5(v_space::text || p_day::text || v_uid::text)::uuid, null, now(), now() + interval '24 hours');
  end if;
  return jsonb_build_object('status', 'ok', 'question', public.dc_question_json(v_space, p_day, v_uid));
end $$;

-- Dias em que os dois responderam (história do casal).
create or replace function public.question_history(p_before date default null, p_limit integer default 20) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(public.dc_question_json(d.space_id, d.day, auth.uid()) order by d.day desc), '[]'::jsonb)
  from (select space_id, day from public.question_answers
        where space_id = public.dc_active_space_of(auth.uid()) and (p_before is null or day < p_before)
        group by space_id, day having count(*) = 2
        order by day desc limit least(coalesce(p_limit, 20), 50)) d
$$;

-- ---------------------------------------------------------------------------
-- Recap do mês (no fuso de quem pede), só do vínculo ativo.
-- ---------------------------------------------------------------------------
create or replace function public.month_recap(p_year integer, p_month integer) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  v_space uuid := public.dc_active_space_of(v_uid);
  v_zone text;
  v_from timestamptz;
  v_to timestamptz;
begin
  if v_space is null then return null; end if;
  if p_month not between 1 and 12 or p_year not between 2020 and 2100 then
    raise exception using errcode = 'P0001', message = 'dc:invalid_month';
  end if;
  select time_zone into v_zone from public.profiles where id = v_uid;
  v_from := make_timestamp(p_year, p_month, 1, 0, 0, 0) at time zone v_zone;
  v_to := (make_timestamp(p_year, p_month, 1, 0, 0, 0) + interval '1 month') at time zone v_zone;
  return (
    with m as (
      select m.id, m.author_id, m.body, m.published_at, a.object_path
      from public.moments m left join public.media_assets a on a.id = m.media_id and a.state = 'attached'
      where m.space_id = v_space and m.state = 'published' and m.published_at >= v_from and m.published_at < v_to)
    select jsonb_build_object(
      'year', p_year, 'month', p_month,
      'moments_mine', (select count(*) from m where author_id = v_uid),
      'moments_partner', (select count(*) from m where author_id <> v_uid),
      'photos', (select count(*) from m where object_path is not null),
      'days_with_moments', (select count(distinct (published_at at time zone v_zone)::date) from m),
      'reactions', (select count(*) from public.reactions r join m on m.id = r.moment_id where r.active),
      'plans_confirmed', (select count(*) from public.plans p join public.plan_revisions r on r.id = p.confirmed_revision_id
                          where p.space_id = v_space and p.state = 'confirmed'
                            and coalesce(r.starts_at, (r.local_date::timestamp at time zone r.ref_zone)) >= v_from
                            and coalesce(r.starts_at, (r.local_date::timestamp at time zone r.ref_zone)) < v_to),
      'questions_both', (select count(*) from (select day from public.question_answers
                          where space_id = v_space and day >= (v_from at time zone v_zone)::date
                            and day < (v_to at time zone v_zone)::date group by day having count(*) = 2) q),
      'first', (select jsonb_build_object('id', id, 'author_id', author_id, 'body', body, 'published_at', published_at)
                from m order by published_at limit 1),
      'photo_moments', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'author_id', author_id, 'media_path', object_path)
                                  order by published_at desc)
                                 from (select * from m where object_path is not null order by published_at desc limit 9) x), '[]'::jsonb))
  );
end $$;

-- ---------------------------------------------------------------------------
-- Avisos: novas categorias (status e pergunta) e revalidação delas.
-- ---------------------------------------------------------------------------
alter table public.notification_intents drop constraint notification_intents_category_check;
alter table public.notification_intents add constraint notification_intents_category_check
  check (category in ('moment', 'plan_proposed', 'plan_confirmed', 'plan_cancelled', 'plan_reminder', 'status', 'question'));

create or replace function public.dc_claim_notifications(p_limit integer default 50)
returns table(intent_id bigint, recipient_id uuid, category text, locale text, object_id uuid, starts_at timestamptz)
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  i public.notification_intents;
  p public.profiles;
  pl public.plans;
  rv public.plan_revisions;
  v_local timestamp;
  v_minute integer;
  v_ok boolean;
  v_pref boolean;
begin
  for i in
    select * from public.notification_intents n
     where n.state = 'pending' and n.due_at <= now()
     order by n.due_at limit p_limit for update skip locked
  loop
    select * into p from public.profiles where id = i.recipient_id;
    if p.deleted_at is not null or not public.dc_is_active_member(i.space_id, i.recipient_id) then
      update public.notification_intents set state = 'cancelled', finished_at = now() where id = i.id; continue;
    end if;
    if i.expires_at <= now() then
      update public.notification_intents set state = 'expired', finished_at = now() where id = i.id; continue;
    end if;
    v_pref := case when i.category in ('moment', 'status', 'question') then p.notify_moments
                   when i.category = 'plan_reminder' then p.notify_reminders
                   else p.notify_plans end;
    if not v_pref then
      update public.notification_intents set state = 'skipped', finished_at = now() where id = i.id; continue;
    end if;
    -- O objeto ainda está no estado que motivou o aviso?
    v_ok := true;
    rv := null;
    if i.category = 'moment' then
      v_ok := exists (select 1 from public.moments where id = i.object_id and state = 'published');
    elsif i.category = 'status' then
      -- Só o status mais recente vale; um status trocado ou vencido não avisa.
      v_ok := exists (select 1 from public.member_status where set_id = i.object_id and expires_at > now());
    elsif i.category = 'question' then
      v_ok := true;
    else
      select * into pl from public.plans where id = i.object_id;
      if i.category = 'plan_proposed' then
        v_ok := pl.state <> 'cancelled' and pl.pending_revision_id = i.revision_id;
      elsif i.category = 'plan_confirmed' then
        v_ok := pl.state = 'confirmed' and pl.confirmed_revision_id = i.revision_id;
      elsif i.category = 'plan_reminder' then
        select * into rv from public.plan_revisions where id = i.revision_id;
        v_ok := pl.state = 'confirmed' and pl.confirmed_revision_id = i.revision_id and rv.starts_at > now();
      elsif i.category = 'plan_cancelled' then
        v_ok := pl.state = 'cancelled';
      end if;
    end if;
    if not coalesce(v_ok, false) then
      update public.notification_intents set state = 'cancelled', finished_at = now() where id = i.id; continue;
    end if;
    -- Silêncio no fuso de quem recebe: lembrete perde a validade; o resto espera o fim.
    v_local := now() at time zone p.time_zone;
    v_minute := extract(hour from v_local)::int * 60 + extract(minute from v_local)::int;
    if public.dc_in_window(v_minute, p.quiet_from, p.quiet_to) then
      if i.category = 'plan_reminder' then
        update public.notification_intents set state = 'expired', finished_at = now() where id = i.id;
      else
        update public.notification_intents
           set due_at = ((date_trunc('day', v_local) + make_interval(mins => p.quiet_to)
                          + case when date_trunc('day', v_local) + make_interval(mins => p.quiet_to) <= v_local
                                 then interval '1 day' else interval '0' end) at time zone p.time_zone)
         where id = i.id;
      end if;
      continue;
    end if;
    update public.notification_intents set state = 'sending', attempts = attempts + 1 where id = i.id;
    intent_id := i.id; recipient_id := i.recipient_id; category := i.category; locale := p.locale;
    object_id := i.object_id; starts_at := rv.starts_at;
    return next;
  end loop;
end $$;


-- Fim do vínculo ou da conta apaga os status.
create or replace function public.dc_clear_space_status() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.state = 'ended' and old.state <> 'ended' then
    delete from public.member_status where space_id = new.id;
  end if;
  return null;
end $$;
create trigger couple_spaces_clear_status after update of state on public.couple_spaces
  for each row execute function public.dc_clear_space_status();

-- A exportação inclui as suas respostas da pergunta do dia (autoria própria).
alter function public.dc_export_data(uuid) rename to dc_export_data_v1;
revoke execute on function public.dc_export_data_v1(uuid) from public;
create or replace function public.dc_export_data(p_user uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select public.dc_export_data_v1(p_user) || jsonb_build_object(
    'question_answers', coalesce((select jsonb_agg(jsonb_build_object('day', a.day, 'question', q.text_pt,
                          'question_en', q.text_en, 'answer', a.body) order by a.day)
                        from public.question_answers a join public.daily_questions q on q.id = a.question_id
                        where a.user_id = p_user), '[]'::jsonb))
$$;

-- ---------------------------------------------------------------------------
-- Permissões
-- ---------------------------------------------------------------------------
alter table public.member_status enable row level security;
alter table public.daily_questions enable row level security;
alter table public.question_answers enable row level security;

revoke execute on function
  public.dc_status_json(public.member_status), public.set_status(text), public.couple_status(),
  public.dc_question_day(uuid), public.dc_question_for(uuid, date), public.dc_question_json(uuid, date, uuid),
  public.today_question(), public.answer_question(date, text), public.question_history(date, integer),
  public.month_recap(integer, integer), public.dc_claim_notifications(integer),
  public.dc_clear_space_status(), public.dc_export_data(uuid)
from public;
grant execute on function
  public.set_status(text), public.couple_status(), public.today_question(), public.answer_question(date, text),
  public.question_history(date, integer), public.month_recap(integer, integer)
to authenticated;
