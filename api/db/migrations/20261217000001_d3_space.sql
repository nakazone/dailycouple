-- D3 (especificação V2, seções 8 a 11): desejos, presentes surpresa, tarefas, rituais,
-- desafios, XP e recompensas combinadas. Toda escrita passa por estas funções; o cliente
-- não tem DML direto. Ator vem da sessão (auth.uid()), nunca do corpo da chamada.

create or replace function public.dc_raise(p_code text) returns void
language plpgsql immutable as $$
begin
  raise exception using errcode = 'P0001', message = 'dc:' || p_code;
end $$;

create or replace function public.dc_https_ok(p text) returns boolean
language sql immutable as $$ select p is null or (char_length(p) <= 2000 and p ~ '^https://[^\s]+$') $$;

create or replace function public.dc_local_today(p_zone text) returns date
language sql stable as $$ select (now() at time zone p_zone)::date $$;

create or replace function public.dc_my_zone() returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select time_zone from public.profiles where id = auth.uid()
$$;

-- ===========================================================================
-- Desejos (seção 11)
-- ===========================================================================
create table public.wish_items (
  id uuid primary key,                                  -- gerado pelo app: retry não duplica
  author_id uuid not null references public.profiles(id),
  space_id uuid references public.couple_spaces(id),    -- espaço em que foi compartilhado
  visibility text not null check (visibility in ('private', 'shared')),
  kind text not null check (kind in ('personal', 'gift', 'experience', 'place', 'trip', 'goal')),
  title text,
  note text check (note is null or char_length(note) <= 2000),
  url text check (public.dc_https_ok(url)),
  for_whom text check (for_whom in ('me', 'partner', 'us')),
  price_amount numeric(12, 2) check (price_amount is null or price_amount >= 0),
  price_currency text check (price_currency is null or price_currency ~ '^[A-Z]{3}$'),
  price_date date,
  duration_minutes integer check (duration_minutes is null or duration_minutes between 5 and 1440),
  format text check (format in ('remote', 'in_person', 'any')),
  cost_level smallint check (cost_level between 0 and 3),
  state text not null default 'idea' check (state in ('idea', 'planned', 'done', 'archived', 'deleted')),
  revision integer not null default 1,                  -- muda em edição material: interesses antigos não valem
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  check (state = 'deleted' or char_length(title) between 1 and 100),
  check (visibility = 'private' or space_id is not null)
);
create index wish_items_space on public.wish_items(space_id) where visibility = 'shared';
create index wish_items_author on public.wish_items(author_id);

create table public.wish_interests (
  item_id uuid not null references public.wish_items(id),
  user_id uuid not null references public.profiles(id),
  revision integer not null,
  interested boolean not null,
  updated_at timestamptz not null default now(),
  primary key (item_id, user_id)
);

create table public.wish_plans (
  item_id uuid not null references public.wish_items(id),
  plan_id uuid not null references public.plans(id),
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  primary key (item_id, plan_id)
);

-- Quem pode ler: o autor sempre; o par só se compartilhado no vínculo ativo atual.
create or replace function public.dc_wish_readable(w public.wish_items, p_uid uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select w.state <> 'deleted' and (w.author_id = p_uid
    or (w.visibility = 'shared' and public.dc_is_active_member(w.space_id, p_uid)))
$$;

create or replace function public.dc_wish_json(w public.wish_items, p_uid uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'id', w.id, 'mine', w.author_id = p_uid, 'visibility', w.visibility, 'kind', w.kind, 'title', w.title,
    'note', w.note, 'url', w.url, 'for_whom', w.for_whom, 'price_amount', w.price_amount,
    'price_currency', w.price_currency, 'price_date', w.price_date, 'duration_minutes', w.duration_minutes,
    'format', w.format, 'cost_level', w.cost_level, 'state', w.state, 'revision', w.revision,
    'version', w.version, 'created_at', w.created_at, 'updated_at', w.updated_at,
    'my_interest', coalesce((select interested from public.wish_interests
                              where item_id = w.id and user_id = p_uid and revision = w.revision), false),
    -- Interesse do par só existe num item compartilhado do vínculo ativo.
    'partner_interest', case when w.visibility = 'shared' and public.dc_is_active_member(w.space_id, p_uid) then
        coalesce((select interested from public.wish_interests i
                   where i.item_id = w.id and i.user_id <> p_uid and i.revision = w.revision), false) else false end,
    'plans', coalesce((select jsonb_agg(jsonb_build_object('plan_id', p.id, 'state', p.state) order by wp.created_at)
                         from public.wish_plans wp join public.plans p on p.id = wp.plan_id
                        where wp.item_id = w.id and public.dc_is_active_member(p.space_id, p_uid)), '[]'::jsonb))
$$;

create or replace function public.save_wish(
  p_id uuid, p_base_version integer, p_visibility text, p_kind text, p_title text, p_note text default null,
  p_url text default null, p_for_whom text default null, p_price_amount numeric default null,
  p_price_currency text default null, p_duration_minutes integer default null, p_format text default null,
  p_cost_level smallint default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  v_space uuid := public.dc_active_space_of(v_uid);
  v_title text := public.dc_clean_text(coalesce(p_title, ''));
  v_note text := nullif(public.dc_clean_text(coalesce(p_note, '')), '');
  v_url text := nullif(btrim(coalesce(p_url, '')), '');
  w public.wish_items;
  v_material boolean;
begin
  if char_length(v_title) not between 1 and 100 then perform public.dc_raise('invalid_title'); end if;
  if v_note is not null and char_length(v_note) > 2000 then perform public.dc_raise('text_too_long'); end if;
  if not public.dc_https_ok(v_url) then perform public.dc_raise('invalid_url'); end if;
  if p_visibility not in ('private', 'shared') then perform public.dc_raise('invalid_visibility'); end if;
  if p_price_amount is not null and (p_price_currency is null or p_price_currency !~ '^[A-Z]{3}$') then
    perform public.dc_raise('invalid_currency');
  end if;
  if p_visibility = 'shared' and v_space is null then return jsonb_build_object('status', 'bond_not_active'); end if;

  select * into w from public.wish_items where id = p_id for update;
  if w.id is null then
    if p_base_version is not null then perform public.dc_raise('not_found'); end if;
    insert into public.wish_items(id, author_id, space_id, visibility, kind, title, note, url, for_whom,
      price_amount, price_currency, price_date, duration_minutes, format, cost_level)
    values (p_id, v_uid, case when p_visibility = 'shared' then v_space end, p_visibility, p_kind, v_title, v_note,
      v_url, p_for_whom, p_price_amount, case when p_price_amount is not null then p_price_currency end,
      case when p_price_amount is not null then current_date end, p_duration_minutes, p_format, p_cost_level)
    returning * into w;
    return jsonb_build_object('status', 'ok', 'wish', public.dc_wish_json(w, v_uid));
  end if;
  -- Não revela a existência de item de outra pessoa.
  if w.author_id <> v_uid then perform public.dc_raise('not_found'); end if;
  if w.state = 'deleted' then return jsonb_build_object('status', 'deleted'); end if;
  if p_base_version is null then  -- retry da criação
    return jsonb_build_object('status', 'ok', 'duplicate', true, 'wish', public.dc_wish_json(w, v_uid));
  end if;
  if p_base_version <> w.version then
    return jsonb_build_object('status', 'version_conflict', 'wish', public.dc_wish_json(w, v_uid));
  end if;
  v_material := w.title is distinct from v_title or w.kind is distinct from p_kind or w.note is distinct from v_note
             or w.url is distinct from v_url or w.for_whom is distinct from p_for_whom;
  update public.wish_items set
    visibility = p_visibility,
    space_id = case when p_visibility = 'shared' then coalesce(case when w.visibility = 'shared' then w.space_id end, v_space) end,
    kind = p_kind, title = v_title, note = v_note, url = v_url, for_whom = p_for_whom,
    price_amount = p_price_amount, price_currency = case when p_price_amount is not null then p_price_currency end,
    price_date = case when p_price_amount is distinct from w.price_amount then
                   case when p_price_amount is not null then current_date end else w.price_date end,
    duration_minutes = p_duration_minutes, format = p_format, cost_level = p_cost_level,
    revision = w.revision + case when v_material then 1 else 0 end,
    version = w.version + 1, updated_at = now()
  where id = p_id returning * into w;
  return jsonb_build_object('status', 'ok', 'wish', public.dc_wish_json(w, v_uid));
end $$;

create or replace function public.list_wishes(p_include_archived boolean default false) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(public.dc_wish_json(w, auth.uid()) order by w.updated_at desc, w.id), '[]'::jsonb)
  from public.wish_items w
  where public.dc_wish_readable(w, auth.uid()) and (p_include_archived or w.state <> 'archived')
$$;

create or replace function public.set_wish_interest(p_id uuid, p_interested boolean) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  w public.wish_items;
begin
  select * into w from public.wish_items where id = p_id;
  if w.id is null or not public.dc_wish_readable(w, v_uid) then perform public.dc_raise('not_found'); end if;
  insert into public.wish_interests(item_id, user_id, revision, interested)
  values (p_id, v_uid, w.revision, coalesce(p_interested, false))
  on conflict (item_id, user_id) do update set revision = excluded.revision, interested = excluded.interested, updated_at = now();
  return jsonb_build_object('status', 'ok', 'wish', public.dc_wish_json(w, v_uid));
end $$;

create or replace function public.set_wish_state(p_id uuid, p_state text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  w public.wish_items;
begin
  if p_state not in ('idea', 'done', 'archived') then perform public.dc_raise('invalid_state'); end if;
  select * into w from public.wish_items where id = p_id for update;
  if w.id is null or w.author_id <> v_uid or w.state = 'deleted' then perform public.dc_raise('not_found'); end if;
  update public.wish_items set state = case when p_state = 'idea' and exists (select 1 from public.wish_plans where item_id = p_id)
                                            then 'planned' else p_state end,
         version = version + 1, updated_at = now()
   where id = p_id returning * into w;
  if p_state = 'done' and w.visibility = 'shared' then
    perform public.dc_grant_achievement(w.space_id, 'wish_done');
  end if;
  return jsonb_build_object('status', 'ok', 'wish', public.dc_wish_json(w, v_uid));
end $$;

-- Excluir: some o conteúdo; ligações mostram "item indisponível". Sem cópia oculta.
create or replace function public.delete_wish(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := public.dc_require_user();
begin
  update public.wish_items
     set state = 'deleted', title = null, note = null, url = null, price_amount = null, price_currency = null,
         price_date = null, deleted_at = now(), version = version + 1, updated_at = now()
   where id = p_id and author_id = v_uid and state <> 'deleted';
  delete from public.wish_interests where item_id = p_id
    and exists (select 1 from public.wish_items where id = p_id and author_id = v_uid);
  return jsonb_build_object('status', 'deleted');
end $$;

-- "Propor plano" a partir do desejo: cria a proposta (mesma regra de planos) e a ligação.
-- Interesse não é aceite; a proposta precisa da concordância normal dos dois.
create or replace function public.propose_plan_from_wish(
  p_wish_id uuid, p_plan_id uuid, p_kind text, p_activity text, p_local_date date, p_local_time time,
  p_zone text, p_duration_minutes integer default null, p_link text default null, p_note text default null,
  p_occurrence text default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  v_space uuid := public.dc_active_space_of(v_uid);
  w public.wish_items;
  r jsonb;
begin
  select * into w from public.wish_items where id = p_wish_id;
  if w.id is null or not public.dc_wish_readable(w, v_uid) then perform public.dc_raise('not_found'); end if;
  if v_space is null then return jsonb_build_object('status', 'bond_not_active'); end if;
  r := public.propose_plan(p_plan_id, v_space, p_kind, p_activity, p_local_date, p_local_time, p_zone,
                           p_duration_minutes, p_link, p_note, p_occurrence);
  if r->>'status' = 'ok' then
    insert into public.wish_plans(item_id, plan_id, created_by) values (p_wish_id, p_plan_id, v_uid)
    on conflict do nothing;
    update public.wish_items set state = 'planned', updated_at = now() where id = p_wish_id and state = 'idea';
  end if;
  return r;
end $$;

-- Ideias rápidas ("temos 20 minutos"): filtra desejos declarados, sem IA.
create or replace function public.quick_ideas(p_minutes integer, p_format text default null, p_max_cost smallint default null)
returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(public.dc_wish_json(w, auth.uid()) order by w.duration_minutes nulls last, w.updated_at desc), '[]'::jsonb)
  from public.wish_items w
  where public.dc_wish_readable(w, auth.uid()) and w.state in ('idea', 'planned')
    and w.kind in ('experience', 'place', 'goal', 'personal')
    and (p_minutes is null or w.duration_minutes <= p_minutes)
    and (p_format is null or w.format in (p_format, 'any'))
    and (p_max_cost is null or coalesce(w.cost_level, 0) <= p_max_cost)
$$;

-- ===========================================================================
-- Presentes e surpresas: preparo é um objeto só do dono; revelar cria outra projeção.
-- ===========================================================================
create table public.gift_preparations (
  id uuid primary key,
  owner_id uuid not null references public.profiles(id),
  recipient_id uuid references public.profiles(id),
  source_wish_id uuid references public.wish_items(id),
  title text not null check (char_length(title) between 1 and 100),
  note text check (note is null or char_length(note) <= 2000),
  state text not null default 'preparing' check (state in ('preparing', 'ready', 'revealed', 'cancelled')),
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index gift_preparations_owner on public.gift_preparations(owner_id);

create table public.gift_reveals (
  id uuid primary key,
  preparation_id uuid not null unique references public.gift_preparations(id),
  space_id uuid not null references public.couple_spaces(id),
  from_id uuid not null references public.profiles(id),
  to_id uuid not null references public.profiles(id),
  title text not null check (char_length(title) between 1 and 100),
  message text check (message is null or char_length(message) <= 2000),
  revealed_at timestamptz not null default now()
);

create or replace function public.dc_gift_json(g public.gift_preparations) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('id', g.id, 'title', g.title, 'note', g.note, 'state', g.state, 'version', g.version,
    'source_wish_id', g.source_wish_id,
    'source_wish_title', (select w.title from public.wish_items w where w.id = g.source_wish_id
                           and public.dc_wish_readable(w, g.owner_id)),
    'created_at', g.created_at, 'updated_at', g.updated_at)
$$;

create or replace function public.save_gift(
  p_id uuid, p_base_version integer, p_title text, p_note text default null, p_source_wish_id uuid default null,
  p_state text default 'preparing'
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  v_title text := public.dc_clean_text(coalesce(p_title, ''));
  v_note text := nullif(public.dc_clean_text(coalesce(p_note, '')), '');
  g public.gift_preparations;
  w public.wish_items;
begin
  if char_length(v_title) not between 1 and 100 then perform public.dc_raise('invalid_title'); end if;
  if p_state not in ('preparing', 'ready', 'cancelled') then perform public.dc_raise('invalid_state'); end if;
  if p_source_wish_id is not null then
    select * into w from public.wish_items where id = p_source_wish_id;
    if w.id is null or not public.dc_wish_readable(w, v_uid) then perform public.dc_raise('not_found'); end if;
  end if;
  select * into g from public.gift_preparations where id = p_id for update;
  if g.id is null then
    insert into public.gift_preparations(id, owner_id, recipient_id, source_wish_id, title, note, state)
    values (p_id, v_uid, public.dc_partner_of(v_uid), p_source_wish_id, v_title, v_note, p_state)
    returning * into g;
  elsif g.owner_id <> v_uid then perform public.dc_raise('not_found');
  elsif p_base_version is null then null;  -- retry
  elsif g.state = 'revealed' then return jsonb_build_object('status', 'already_revealed', 'gift', public.dc_gift_json(g));
  elsif p_base_version <> g.version then return jsonb_build_object('status', 'version_conflict', 'gift', public.dc_gift_json(g));
  else
    update public.gift_preparations set title = v_title, note = v_note, source_wish_id = p_source_wish_id,
      state = p_state, version = version + 1, updated_at = now() where id = p_id returning * into g;
  end if;
  return jsonb_build_object('status', 'ok', 'gift', public.dc_gift_json(g));
end $$;

create or replace function public.list_gifts() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(public.dc_gift_json(g) order by g.updated_at desc), '[]'::jsonb)
  from public.gift_preparations g where g.owner_id = auth.uid()
$$;

-- Revelar: só o título e a mensagem escolhidos vão para o par. Nota, origem e estado ficam privados.
create or replace function public.reveal_gift(p_id uuid, p_reveal_id uuid, p_title text, p_message text default null)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  v_space uuid := public.dc_active_space_of(v_uid);
  v_to uuid := public.dc_partner_of(v_uid);
  v_title text := public.dc_clean_text(coalesce(p_title, ''));
  v_msg text := nullif(public.dc_clean_text(coalesce(p_message, '')), '');
  g public.gift_preparations;
begin
  select * into g from public.gift_preparations where id = p_id for update;
  if g.id is null or g.owner_id <> v_uid then perform public.dc_raise('not_found'); end if;
  if exists (select 1 from public.gift_reveals where preparation_id = p_id) then
    return jsonb_build_object('status', 'ok', 'duplicate', true);
  end if;
  if v_space is null then return jsonb_build_object('status', 'bond_not_active'); end if;
  if g.state = 'cancelled' then return jsonb_build_object('status', 'cancelled'); end if;
  if char_length(v_title) not between 1 and 100 then perform public.dc_raise('invalid_title'); end if;
  if v_msg is not null and char_length(v_msg) > 2000 then perform public.dc_raise('text_too_long'); end if;
  insert into public.gift_reveals(id, preparation_id, space_id, from_id, to_id, title, message)
  values (p_reveal_id, p_id, v_space, v_uid, v_to, v_title, v_msg);
  update public.gift_preparations set state = 'revealed', version = version + 1, updated_at = now() where id = p_id;
  perform public.dc_enqueue_notification(v_to, v_space, 'gift', p_reveal_id, null, now(), now() + interval '2 days');
  return jsonb_build_object('status', 'ok');
end $$;

create or replace function public.list_reveals() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'from_me', r.from_id = auth.uid(), 'title', r.title,
           'message', r.message, 'revealed_at', r.revealed_at) order by r.revealed_at desc), '[]'::jsonb)
  from public.gift_reveals r
  where r.space_id = public.dc_active_space_of(auth.uid()) and auth.uid() in (r.from_id, r.to_id)
$$;

-- ===========================================================================
-- Ações: tarefas e rituais (seções 8 e 9)
-- ===========================================================================
create table public.actions (
  id uuid primary key,
  author_id uuid not null references public.profiles(id),
  space_id uuid references public.couple_spaces(id),
  visibility text not null check (visibility in ('private', 'shared')),
  kind text not null check (kind in ('task', 'ritual')),
  title text not null check (char_length(title) between 1 and 100),
  note text check (note is null or char_length(note) <= 2000),
  rule text not null check (rule in ('individual', 'joint')),
  zone text not null,
  due_date date,
  freq text check (freq in ('daily', 'weekly')),
  weekdays smallint[],                      -- 0 = domingo ... 6 = sábado (ISO dow % 7)
  starts_on date,
  ends_on date,
  paused boolean not null default false,
  context_type text check (context_type in ('plan', 'wish', 'challenge')),
  context_id uuid,
  state text not null default 'proposed' check (state in ('proposed', 'active', 'done', 'cancelled')),
  revision integer not null default 1,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (visibility = 'private' or space_id is not null),
  check (kind = 'task' or (freq is not null and starts_on is not null))
);
create index actions_space on public.actions(space_id);
create index actions_author on public.actions(author_id);
create index actions_context on public.actions(context_type, context_id);

create table public.action_participants (
  action_id uuid not null references public.actions(id),
  user_id uuid not null references public.profiles(id),
  revision integer not null,
  required boolean not null default true,
  response text not null check (response in ('invited', 'accepted', 'declined')),
  responded_at timestamptz,
  primary key (action_id, user_id)
);

create table public.action_occurrences (
  id uuid primary key default gen_random_uuid(),
  action_id uuid not null references public.actions(id),
  period_key text not null,                 -- 'once' ou a data civil do ritual
  ordinal integer not null default 1,
  revision integer not null,                -- snapshot da revisão; não faz parte da identidade
  starts_on date not null,
  zone text not null,
  state text not null default 'pending' check (state in ('pending', 'done', 'skipped', 'cancelled')),
  closed_at timestamptz,
  close_version integer not null default 0,
  unique (action_id, period_key, ordinal)
);
create index action_occurrences_action on public.action_occurrences(action_id, starts_on);

create table public.action_completions (
  occurrence_id uuid not null references public.action_occurrences(id),
  user_id uuid not null references public.profiles(id),
  revision integer not null,
  done boolean not null,
  version integer not null default 1,
  updated_at timestamptz not null default now(),
  primary key (occurrence_id, user_id)
);

create table public.action_items (
  id uuid primary key,
  action_id uuid not null references public.actions(id),
  author_id uuid not null references public.profiles(id),
  body text not null check (char_length(body) between 1 and 200),
  done boolean not null default false,
  done_by uuid references public.profiles(id),
  deleted boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.action_notes (
  id uuid primary key,
  action_id uuid not null references public.actions(id),
  author_id uuid not null references public.profiles(id),
  kind text not null check (kind in ('note', 'blocker', 'help')),
  body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now()
);

create or replace function public.dc_action_readable(a public.actions, p_uid uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select (a.visibility = 'private' and a.author_id = p_uid)
      or (a.visibility = 'shared' and public.dc_is_active_member(a.space_id, p_uid))
$$;

-- Pode mudar: ação privada do autor, ou compartilhada com vínculo ativo.
create or replace function public.dc_action_for_change(p_id uuid, p_uid uuid) returns public.actions
language plpgsql security definer set search_path = public, pg_temp as $$
declare a public.actions;
begin
  select * into a from public.actions where id = p_id for update;
  if a.id is null or not public.dc_action_readable(a, p_uid) then perform public.dc_raise('not_found'); end if;
  return a;
end $$;

create or replace function public.dc_action_recompute_state(p_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare a public.actions;
begin
  select * into a from public.actions where id = p_id;
  if a.state in ('cancelled') then return; end if;
  if exists (select 1 from public.action_participants where action_id = p_id and required
              and (response <> 'accepted' or revision <> a.revision)) then
    update public.actions set state = 'proposed' where id = p_id and state <> 'proposed';
  elsif a.state = 'proposed' then
    update public.actions set state = 'active' where id = p_id;
  end if;
end $$;

-- Gera ocorrências do ritual para hoje e os próximos dias, no fuso da regra. A chave
-- (ação, dia, ordinal) não inclui a revisão: repetir o job ou mudar a regra não duplica.
create or replace function public.dc_generate_occurrences(p_action uuid, p_days integer default 7) returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  a public.actions;
  d date;
  n integer := 0;
  v_today date;
begin
  select * into a from public.actions where id = p_action;
  if a.kind <> 'ritual' or a.state <> 'active' or a.paused then return 0; end if;
  if a.visibility = 'shared' and not exists (select 1 from public.couple_spaces where id = a.space_id and state = 'active') then
    return 0;
  end if;
  v_today := public.dc_local_today(a.zone);
  for d in select generate_series(greatest(v_today, a.starts_on), v_today + p_days, interval '1 day')::date loop
    exit when a.ends_on is not null and d > a.ends_on;
    if a.freq = 'daily' or (extract(dow from d)::smallint = any(a.weekdays)) then
      insert into public.action_occurrences(action_id, period_key, ordinal, revision, starts_on, zone)
      values (a.id, d::text, 1, a.revision, d, a.zone)
      on conflict (action_id, period_key, ordinal) do nothing;
      if found then n := n + 1; end if;
    end if;
  end loop;
  return n;
end $$;

-- Rotina interna do agendador (sem EXECUTE para o cliente).
create or replace function public.dc_generate_all_occurrences() returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id uuid; n integer := 0;
begin
  for v_id in select id from public.actions where kind = 'ritual' and state = 'active' and not paused loop
    n := n + public.dc_generate_occurrences(v_id);
  end loop;
  return n;
end $$;

create or replace function public.dc_action_json(a public.actions, p_uid uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'id', a.id, 'mine', a.author_id = p_uid, 'visibility', a.visibility, 'kind', a.kind, 'title', a.title,
    'note', a.note, 'rule', a.rule, 'zone', a.zone, 'due_date', a.due_date, 'freq', a.freq, 'weekdays', a.weekdays,
    'starts_on', a.starts_on, 'ends_on', a.ends_on, 'paused', a.paused, 'context_type', a.context_type,
    'context_id', a.context_id, 'state', a.state, 'revision', a.revision, 'version', a.version,
    'created_at', a.created_at, 'updated_at', a.updated_at,
    'participants', coalesce((select jsonb_agg(jsonb_build_object('me', p.user_id = p_uid, 'response', p.response,
                        'revision', p.revision, 'required', p.required) order by p.user_id = p_uid desc)
                       from public.action_participants p where p.action_id = a.id), '[]'::jsonb),
    'occurrences', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'period_key', o.period_key,
                        'starts_on', o.starts_on, 'state', o.state, 'revision', o.revision,
                        'my_done', coalesce((select c.done from public.action_completions c where c.occurrence_id = o.id
                                              and c.user_id = p_uid and c.revision = o.revision), false),
                        'partner_done', coalesce((select c.done from public.action_completions c where c.occurrence_id = o.id
                                              and c.user_id <> p_uid and c.revision = o.revision), false))
                        order by o.starts_on)
                       from public.action_occurrences o
                      where o.action_id = a.id
                        and (a.kind = 'task' or o.starts_on between public.dc_local_today(a.zone) - 6
                                                               and public.dc_local_today(a.zone) + 7)), '[]'::jsonb),
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'body', i.body, 'done', i.done,
                        'mine', i.author_id = p_uid, 'done_by_me', i.done_by = p_uid) order by i.created_at)
                       from public.action_items i where i.action_id = a.id and not i.deleted), '[]'::jsonb),
    'notes', coalesce((select jsonb_agg(jsonb_build_object('id', n.id, 'kind', n.kind, 'body', n.body,
                        'mine', n.author_id = p_uid, 'created_at', n.created_at) order by n.created_at)
                       from public.action_notes n where n.action_id = a.id), '[]'::jsonb),
    'done_count', (select count(*) from public.action_occurrences o where o.action_id = a.id and o.state = 'done'))
$$;

create or replace function public.save_action(
  p_id uuid, p_base_version integer, p_visibility text, p_kind text, p_title text, p_note text,
  p_rule text, p_who text, p_due_date date default null, p_freq text default null, p_weekdays smallint[] default null,
  p_starts_on date default null, p_ends_on date default null, p_context_type text default null, p_context_id uuid default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  v_space uuid := public.dc_active_space_of(v_uid);
  v_partner uuid := public.dc_partner_of(v_uid);
  v_title text := public.dc_clean_text(coalesce(p_title, ''));
  v_note text := nullif(public.dc_clean_text(coalesce(p_note, '')), '');
  v_zone text := public.dc_my_zone();
  a public.actions;
  v_material boolean;
  v_users uuid[];
  v_u uuid;
  v_rev integer;
begin
  if char_length(v_title) not between 1 and 100 then perform public.dc_raise('invalid_title'); end if;
  if v_note is not null and char_length(v_note) > 2000 then perform public.dc_raise('text_too_long'); end if;
  if p_visibility not in ('private', 'shared') or p_kind not in ('task', 'ritual') or p_rule not in ('individual', 'joint')
     or p_who not in ('me', 'partner', 'both') then
    perform public.dc_raise('invalid_action');
  end if;
  if p_visibility = 'private' and p_who <> 'me' then perform public.dc_raise('invalid_action'); end if;
  if p_kind = 'ritual' then
    if p_freq not in ('daily', 'weekly') or p_starts_on is null then perform public.dc_raise('invalid_recurrence'); end if;
    if p_freq = 'weekly' and (p_weekdays is null or cardinality(p_weekdays) = 0
        or exists (select 1 from unnest(p_weekdays) d where d not between 0 and 6)) then
      perform public.dc_raise('invalid_recurrence');
    end if;
    if p_ends_on is not null and p_ends_on < p_starts_on then perform public.dc_raise('invalid_recurrence'); end if;
  end if;
  if p_visibility = 'shared' and v_space is null then return jsonb_build_object('status', 'bond_not_active'); end if;
  if p_who in ('partner', 'both') and v_partner is null then return jsonb_build_object('status', 'bond_not_active'); end if;
  if p_context_type = 'challenge' and not exists (select 1 from public.challenges c where c.id = p_context_id
       and public.dc_is_active_member(c.space_id, v_uid)) then
    perform public.dc_raise('not_found');
  end if;
  v_users := case p_who when 'me' then array[v_uid] when 'partner' then array[v_partner] else array[v_uid, v_partner] end;

  select * into a from public.actions where id = p_id for update;
  if a.id is null then
    if p_base_version is not null then perform public.dc_raise('not_found'); end if;
    insert into public.actions(id, author_id, space_id, visibility, kind, title, note, rule, zone, due_date, freq,
      weekdays, starts_on, ends_on, context_type, context_id)
    values (p_id, v_uid, case when p_visibility = 'shared' then v_space end, p_visibility, p_kind, v_title, v_note,
      p_rule, v_zone, p_due_date, case when p_kind = 'ritual' then p_freq end,
      case when p_kind = 'ritual' and p_freq = 'weekly' then p_weekdays end,
      case when p_kind = 'ritual' then p_starts_on end, case when p_kind = 'ritual' then p_ends_on end,
      p_context_type, p_context_id)
    returning * into a;
    foreach v_u in array v_users loop
      -- Atribuir ao par é convite, não aceite.
      insert into public.action_participants(action_id, user_id, revision, response, responded_at)
      values (p_id, v_u, 1, case when v_u = v_uid then 'accepted' else 'invited' end,
              case when v_u = v_uid then now() end);
      if v_u <> v_uid then
        perform public.dc_enqueue_notification(v_u, v_space, 'action', p_id, null, now(), now() + interval '3 days');
      end if;
    end loop;
    if p_kind = 'task' then
      insert into public.action_occurrences(action_id, period_key, revision, starts_on, zone)
      values (p_id, 'once', 1, coalesce(p_due_date, public.dc_local_today(v_zone)), v_zone);
    end if;
    perform public.dc_action_recompute_state(p_id);
    perform public.dc_generate_occurrences(p_id);
    select * into a from public.actions where id = p_id;
    return jsonb_build_object('status', 'ok', 'action', public.dc_action_json(a, v_uid));
  end if;

  if a.author_id <> v_uid or not public.dc_action_readable(a, v_uid) then perform public.dc_raise('not_found'); end if;
  if p_base_version is null then
    return jsonb_build_object('status', 'ok', 'duplicate', true, 'action', public.dc_action_json(a, v_uid));
  end if;
  if a.state = 'cancelled' then return jsonb_build_object('status', 'cancelled'); end if;
  if p_base_version <> a.version then
    return jsonb_build_object('status', 'version_conflict', 'action', public.dc_action_json(a, v_uid));
  end if;
  if a.visibility <> p_visibility or a.kind <> p_kind then perform public.dc_raise('invalid_action'); end if;
  -- Mudança material (responsáveis, regra, prazo, recorrência, título) é nova revisão.
  v_material := a.title is distinct from v_title or a.rule is distinct from p_rule or a.due_date is distinct from p_due_date
             or a.freq is distinct from (case when p_kind = 'ritual' then p_freq end)
             or a.weekdays is distinct from (case when p_kind = 'ritual' and p_freq = 'weekly' then p_weekdays end)
             or a.starts_on is distinct from (case when p_kind = 'ritual' then p_starts_on end)
             or a.ends_on is distinct from (case when p_kind = 'ritual' then p_ends_on end)
             or (select array_agg(user_id order by user_id) from public.action_participants where action_id = p_id)
                is distinct from (select array_agg(u order by u) from unnest(v_users) u);
  v_rev := a.revision + case when v_material then 1 else 0 end;
  update public.actions set title = v_title, note = v_note, rule = p_rule, due_date = p_due_date,
    freq = case when p_kind = 'ritual' then p_freq end,
    weekdays = case when p_kind = 'ritual' and p_freq = 'weekly' then p_weekdays end,
    starts_on = case when p_kind = 'ritual' then p_starts_on end,
    ends_on = case when p_kind = 'ritual' then p_ends_on end,
    revision = v_rev, version = version + 1, updated_at = now(),
    state = case when v_material and state = 'done' then 'active' else state end
  where id = p_id;
  if v_material then
    delete from public.action_participants where action_id = p_id and user_id <> all(v_users);
    foreach v_u in array v_users loop
      insert into public.action_participants(action_id, user_id, revision, response, responded_at)
      values (p_id, v_u, v_rev, case when v_u = v_uid then 'accepted' else 'invited' end, case when v_u = v_uid then now() end)
      on conflict (action_id, user_id) do update set revision = excluded.revision, response = excluded.response,
        responded_at = excluded.responded_at;
      if v_u <> v_uid then
        perform public.dc_enqueue_notification(v_u, a.space_id, 'action', p_id, null, now(), now() + interval '3 days');
      end if;
    end loop;
    -- Ocorrências abertas passam à nova revisão; concluídas ficam com o snapshot antigo.
    update public.action_occurrences set revision = v_rev,
      starts_on = case when period_key = 'once' then coalesce(p_due_date, starts_on) else starts_on end
     where action_id = p_id and state = 'pending';
    if p_kind = 'ritual' then
      update public.action_occurrences o set state = 'cancelled', closed_at = now()
       where o.action_id = p_id and o.state = 'pending'
         and (o.starts_on < p_starts_on or (p_ends_on is not null and o.starts_on > p_ends_on)
              or (p_freq = 'weekly' and not (extract(dow from o.starts_on)::smallint = any(p_weekdays))));
    end if;
  end if;
  perform public.dc_action_recompute_state(p_id);
  perform public.dc_generate_occurrences(p_id);
  select * into a from public.actions where id = p_id;
  return jsonb_build_object('status', 'ok', 'action', public.dc_action_json(a, v_uid));
end $$;

create or replace function public.respond_participation(p_action_id uuid, p_revision integer, p_accept boolean)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  a public.actions := public.dc_action_for_change(p_action_id, v_uid);
begin
  if a.state = 'cancelled' then return jsonb_build_object('status', 'cancelled'); end if;
  if p_revision is distinct from a.revision then
    return jsonb_build_object('status', 'version_conflict', 'action', public.dc_action_json(a, v_uid));
  end if;
  update public.action_participants set response = case when p_accept then 'accepted' else 'declined' end,
    revision = a.revision, responded_at = now()
   where action_id = p_action_id and user_id = v_uid;
  if not found then perform public.dc_raise('not_participant'); end if;
  -- Recusa não reduz o conjunto requerido: a ação volta a "proposta" até ser revista.
  perform public.dc_action_recompute_state(p_action_id);
  perform public.dc_generate_occurrences(p_action_id);
  select * into a from public.actions where id = p_action_id;
  return jsonb_build_object('status', 'ok', 'action', public.dc_action_json(a, v_uid));
end $$;

-- ===========================================================================
-- XP: ledger append-only, um direito por pessoa/ocorrência/regra, teto diário no fuso fixo
-- da política do espaço. Desfazer compensa; refazer reativa o mesmo direito e o mesmo slot.
-- ===========================================================================
create table public.reward_policies (
  space_id uuid primary key references public.couple_spaces(id),
  policy_version integer not null default 1,
  xp_per_occurrence integer not null default 10,
  daily_cap integer not null default 3,
  zone text not null,
  enabled_at timestamptz not null default now()
);

create table public.xp_entitlements (
  id bigserial primary key,
  space_id uuid not null references public.couple_spaces(id),
  user_id uuid not null references public.profiles(id),
  occurrence_id uuid not null references public.action_occurrences(id),
  rule text not null default 'occurrence_done',
  policy_version integer not null,
  award_day date not null,
  slot integer,                              -- null = teto do dia já atingido: sem XP
  state text not null check (state in ('active', 'reversed', 'capped')),
  unique (user_id, occurrence_id, rule)
);

create table public.xp_ledger (
  id bigserial primary key,
  entitlement_id bigint not null references public.xp_entitlements(id),
  space_id uuid not null references public.couple_spaces(id),
  user_id uuid not null references public.profiles(id),
  delta integer not null,
  reverses_entry_id bigint unique references public.xp_ledger(id),
  created_at timestamptz not null default now()
);
create index xp_ledger_space on public.xp_ledger(space_id, user_id);

create table public.achievements (
  space_id uuid not null references public.couple_spaces(id),
  key text not null,
  achieved_at timestamptz not null default now(),
  primary key (space_id, key)
);

create or replace function public.dc_policy(p_space uuid) returns public.reward_policies
language plpgsql security definer set search_path = public, pg_temp as $$
declare r public.reward_policies;
begin
  insert into public.reward_policies(space_id, zone)
  select p_space, p.time_zone from public.couple_spaces s join public.profiles p on p.id = s.created_by where s.id = p_space
  on conflict (space_id) do nothing;
  select * into r from public.reward_policies where space_id = p_space;
  return r;
end $$;

create or replace function public.dc_grant_achievement(p_space uuid, p_key text) returns void
language sql security definer set search_path = public, pg_temp as $$
  insert into public.achievements(space_id, key) select p_space, p_key where p_space is not null
  on conflict do nothing
$$;

create or replace function public.dc_xp_award(p_space uuid, p_user uuid, p_occ uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  pol public.reward_policies := public.dc_policy(p_space);
  e public.xp_entitlements;
  v_day date;
  v_used integer;
begin
  select * into e from public.xp_entitlements where user_id = p_user and occurrence_id = p_occ and rule = 'occurrence_done' for update;
  if e.id is null then
    v_day := (now() at time zone pol.zone)::date;
    perform pg_advisory_xact_lock(hashtext(p_user::text || v_day::text));
    select count(*) into v_used from public.xp_entitlements
     where user_id = p_user and space_id = p_space and award_day = v_day and slot is not null;
    insert into public.xp_entitlements(space_id, user_id, occurrence_id, policy_version, award_day, slot, state)
    values (p_space, p_user, p_occ, pol.policy_version, v_day,
            case when v_used < pol.daily_cap then v_used + 1 end,
            case when v_used < pol.daily_cap then 'active' else 'capped' end)
    returning * into e;
    if e.state = 'active' then
      insert into public.xp_ledger(entitlement_id, space_id, user_id, delta) values (e.id, p_space, p_user, pol.xp_per_occurrence);
    end if;
  elsif e.state = 'reversed' then
    update public.xp_entitlements set state = 'active' where id = e.id;
    insert into public.xp_ledger(entitlement_id, space_id, user_id, delta) values (e.id, p_space, p_user, pol.xp_per_occurrence);
  end if;
end $$;

create or replace function public.dc_xp_reverse(p_user uuid, p_occ uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  e public.xp_entitlements;
  l public.xp_ledger;
begin
  select * into e from public.xp_entitlements where user_id = p_user and occurrence_id = p_occ and rule = 'occurrence_done' for update;
  if e.id is null or e.state <> 'active' then return; end if;
  select * into l from public.xp_ledger x where x.entitlement_id = e.id and x.delta > 0
     and not exists (select 1 from public.xp_ledger r where r.reverses_entry_id = x.id)
   order by x.id desc limit 1;
  if l.id is not null then
    insert into public.xp_ledger(entitlement_id, space_id, user_id, delta, reverses_entry_id)
    values (e.id, l.space_id, p_user, -l.delta, l.id);
  end if;
  update public.xp_entitlements set state = 'reversed' where id = e.id;  -- o slot continua reservado
end $$;

-- Fecha/reabre a ocorrência conforme a regra e sincroniza XP, conquistas e desafio, numa transação.
create or replace function public.dc_occurrence_settle(p_occ uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  o public.action_occurrences;
  a public.actions;
  v_closed boolean;
  v_u uuid;
  v_count integer;
begin
  select * into o from public.action_occurrences where id = p_occ for update;
  select * into a from public.actions where id = o.action_id;
  if o.state in ('skipped', 'cancelled') then return; end if;
  if a.rule = 'joint' then
    v_closed := not exists (select 1 from public.action_participants p where p.action_id = a.id and p.required
                  and not exists (select 1 from public.action_completions c where c.occurrence_id = o.id
                                   and c.user_id = p.user_id and c.revision = o.revision and c.done));
  else
    v_closed := exists (select 1 from public.action_completions c join public.action_participants p
                          on p.action_id = a.id and p.user_id = c.user_id and p.response = 'accepted'
                         where c.occurrence_id = o.id and c.revision = o.revision and c.done);
  end if;
  if v_closed and o.state = 'pending' then
    update public.action_occurrences set state = 'done', closed_at = now(), close_version = close_version + 1 where id = o.id;
    if a.kind = 'task' then update public.actions set state = 'done', updated_at = now() where id = a.id; end if;
  elsif not v_closed and o.state = 'done' then
    update public.action_occurrences set state = 'pending', closed_at = null, close_version = close_version + 1 where id = o.id;
    if a.kind = 'task' then update public.actions set state = 'active', updated_at = now() where id = a.id and state = 'done'; end if;
  end if;
  -- XP só para ocorrência compartilhada e aceita; ações privadas e surpresas não pontuam.
  if a.visibility = 'shared' then
    for v_u in select p.user_id from public.action_participants p where p.action_id = a.id loop
      if v_closed and exists (select 1 from public.action_completions c where c.occurrence_id = o.id and c.user_id = v_u
                               and c.revision = o.revision and c.done) then
        perform public.dc_xp_award(a.space_id, v_u, o.id);
      else
        perform public.dc_xp_reverse(v_u, o.id);
      end if;
    end loop;
    if v_closed then
      select count(*) into v_count from public.action_occurrences x join public.actions y on y.id = x.action_id
       where y.space_id = a.space_id and y.visibility = 'shared' and x.state = 'done';
      perform public.dc_grant_achievement(a.space_id, 'first_done');
      if v_count >= 10 then perform public.dc_grant_achievement(a.space_id, 'ten_done'); end if;
      if v_count >= 50 then perform public.dc_grant_achievement(a.space_id, 'fifty_done'); end if;
      if a.kind = 'ritual' and (select count(*) from public.action_occurrences where action_id = a.id and state = 'done') >= 7 then
        perform public.dc_grant_achievement(a.space_id, 'ritual_seven');
      end if;
      if a.context_type = 'challenge' then perform public.dc_challenge_check(a.context_id); end if;
    end if;
  end if;
end $$;

create or replace function public.set_completion(p_occurrence_id uuid, p_revision integer, p_done boolean) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  o public.action_occurrences;
  a public.actions;
begin
  select * into o from public.action_occurrences where id = p_occurrence_id;
  if o.id is null then perform public.dc_raise('not_found'); end if;
  a := public.dc_action_for_change(o.action_id, v_uid);
  select * into o from public.action_occurrences where id = p_occurrence_id for update;
  -- Só o participante aceito marca a própria parte, na revisão vigente.
  if not exists (select 1 from public.action_participants where action_id = a.id and user_id = v_uid
                  and response = 'accepted' and revision = a.revision) then
    perform public.dc_raise('not_participant');
  end if;
  if a.state not in ('active', 'done') then return jsonb_build_object('status', 'not_active'); end if;
  if o.state in ('skipped', 'cancelled') then return jsonb_build_object('status', 'closed'); end if;
  if p_revision is distinct from o.revision or o.revision <> a.revision then
    return jsonb_build_object('status', 'version_conflict', 'action', public.dc_action_json(a, v_uid));
  end if;
  insert into public.action_completions(occurrence_id, user_id, revision, done)
  values (o.id, v_uid, o.revision, coalesce(p_done, false))
  on conflict (occurrence_id, user_id) do update set revision = excluded.revision, done = excluded.done,
    version = public.action_completions.version + 1, updated_at = now();
  perform public.dc_occurrence_settle(o.id);
  select * into a from public.actions where id = a.id;
  return jsonb_build_object('status', 'ok', 'action', public.dc_action_json(a, v_uid));
end $$;

create or replace function public.skip_occurrence(p_occurrence_id uuid, p_skip boolean) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  o public.action_occurrences;
  a public.actions;
begin
  select * into o from public.action_occurrences where id = p_occurrence_id;
  if o.id is null then perform public.dc_raise('not_found'); end if;
  a := public.dc_action_for_change(o.action_id, v_uid);
  if not exists (select 1 from public.action_participants where action_id = a.id and user_id = v_uid and response = 'accepted') then
    perform public.dc_raise('not_participant');
  end if;
  if p_skip then
    update public.action_occurrences set state = 'skipped', closed_at = now(), close_version = close_version + 1
     where id = o.id and state = 'pending';
  else
    update public.action_occurrences set state = 'pending', closed_at = null, close_version = close_version + 1
     where id = o.id and state = 'skipped';
  end if;
  select * into a from public.actions where id = a.id;
  return jsonb_build_object('status', 'ok', 'action', public.dc_action_json(a, v_uid));
end $$;

create or replace function public.pause_ritual(p_id uuid, p_paused boolean) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  a public.actions := public.dc_action_for_change(p_id, v_uid);
begin
  if a.kind <> 'ritual' then perform public.dc_raise('invalid_action'); end if;
  if not exists (select 1 from public.action_participants where action_id = p_id and user_id = v_uid and response = 'accepted') then
    perform public.dc_raise('not_participant');
  end if;
  update public.actions set paused = p_paused, version = version + 1, updated_at = now() where id = p_id;
  if p_paused then
    -- Pausa não gera novas ocorrências; as futuras abertas são canceladas, o histórico fica.
    update public.action_occurrences set state = 'cancelled', closed_at = now()
     where action_id = p_id and state = 'pending' and starts_on > public.dc_local_today(a.zone);
  else
    update public.action_occurrences set state = 'pending', closed_at = null
     where action_id = p_id and state = 'cancelled' and starts_on >= public.dc_local_today(a.zone);
    perform public.dc_generate_occurrences(p_id);
  end if;
  select * into a from public.actions where id = p_id;
  return jsonb_build_object('status', 'ok', 'action', public.dc_action_json(a, v_uid));
end $$;

create or replace function public.cancel_action(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  a public.actions := public.dc_action_for_change(p_id, v_uid);
begin
  if a.author_id <> v_uid then perform public.dc_raise('not_author'); end if;
  update public.actions set state = 'cancelled', version = version + 1, updated_at = now() where id = p_id;
  update public.action_occurrences set state = 'cancelled', closed_at = now() where action_id = p_id and state = 'pending';
  return jsonb_build_object('status', 'ok');
end $$;

create or replace function public.add_action_item(p_id uuid, p_action_id uuid, p_body text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  a public.actions := public.dc_action_for_change(p_action_id, v_uid);
  v_body text := public.dc_clean_text(coalesce(p_body, ''));
begin
  if char_length(v_body) not between 1 and 200 then perform public.dc_raise('invalid_title'); end if;
  insert into public.action_items(id, action_id, author_id, body) values (p_id, p_action_id, v_uid, v_body)
  on conflict (id) do nothing;
  select * into a from public.actions where id = p_action_id;
  return jsonb_build_object('status', 'ok', 'action', public.dc_action_json(a, v_uid));
end $$;

create or replace function public.set_action_item(p_item_id uuid, p_done boolean, p_delete boolean default false) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  i public.action_items;
  a public.actions;
begin
  select * into i from public.action_items where id = p_item_id;
  if i.id is null then perform public.dc_raise('not_found'); end if;
  a := public.dc_action_for_change(i.action_id, v_uid);
  if p_delete then
    if i.author_id <> v_uid then perform public.dc_raise('not_author'); end if;
    update public.action_items set deleted = true where id = p_item_id;
  else
    update public.action_items set done = p_done, done_by = case when p_done then v_uid end where id = p_item_id;
  end if;
  select * into a from public.actions where id = i.action_id;
  return jsonb_build_object('status', 'ok', 'action', public.dc_action_json(a, v_uid));
end $$;

create or replace function public.add_action_note(p_id uuid, p_action_id uuid, p_kind text, p_body text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  a public.actions := public.dc_action_for_change(p_action_id, v_uid);
  v_body text := public.dc_clean_text(coalesce(p_body, ''));
begin
  if char_length(v_body) not between 1 and 500 then perform public.dc_raise('text_too_long'); end if;
  insert into public.action_notes(id, action_id, author_id, kind, body) values (p_id, p_action_id, v_uid, p_kind, v_body)
  on conflict (id) do nothing;
  if p_kind = 'help' and a.visibility = 'shared' then
    perform public.dc_enqueue_notification(public.dc_other_member(a.space_id, v_uid), a.space_id, 'action', p_action_id,
      p_id, now(), now() + interval '1 day');
  end if;
  select * into a from public.actions where id = p_action_id;
  return jsonb_build_object('status', 'ok', 'action', public.dc_action_json(a, v_uid));
end $$;

create or replace function public.list_actions(p_kind text default null, p_context_type text default null,
                                               p_context_id uuid default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := public.dc_require_user(); v_id uuid;
begin
  -- Garante as ocorrências de hoje mesmo que o agendador ainda não tenha rodado.
  for v_id in select a.id from public.actions a where a.kind = 'ritual' and a.state = 'active' and not a.paused
                and public.dc_action_readable(a, v_uid) loop
    perform public.dc_generate_occurrences(v_id);
  end loop;
  return (select coalesce(jsonb_agg(public.dc_action_json(a, v_uid)
            order by (a.state = 'cancelled'), (a.state = 'done'), a.due_date nulls last, a.created_at desc), '[]'::jsonb)
          from public.actions a
          where public.dc_action_readable(a, v_uid) and a.state <> 'cancelled'
            and (p_kind is null or a.kind = p_kind)
            and (p_context_type is null or (a.context_type = p_context_type and a.context_id = p_context_id)));
end $$;

-- ===========================================================================
-- Desafios: objetivo, período e etapas (ações ligadas). Aceite fixa a meta.
-- ===========================================================================
create table public.challenges (
  id uuid primary key,
  space_id uuid not null references public.couple_spaces(id),
  author_id uuid not null references public.profiles(id),
  title text not null check (char_length(title) between 1 and 100),
  goal_count integer not null check (goal_count between 1 and 1000),
  starts_on date not null,
  ends_on date not null,
  zone text not null,
  mode text not null check (mode in ('cooperative', 'individual')),
  revision integer not null default 1,
  state text not null default 'proposed' check (state in ('proposed', 'active', 'completed', 'cancelled')),
  completed_at timestamptz,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  check (ends_on >= starts_on)
);

create table public.challenge_participants (
  challenge_id uuid not null references public.challenges(id),
  user_id uuid not null references public.profiles(id),
  revision integer not null,
  response text not null check (response in ('invited', 'accepted', 'declined')),
  primary key (challenge_id, user_id)
);

create or replace function public.dc_challenge_progress(c public.challenges) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  with occ as (
    select o.id from public.action_occurrences o join public.actions a on a.id = o.action_id
     where a.context_type = 'challenge' and a.context_id = c.id and a.visibility = 'shared' and o.state = 'done'
       and (o.closed_at at time zone c.zone)::date between c.starts_on and c.ends_on)
  select jsonb_build_object(
    'total', (select count(*) from occ),
    'per_user', coalesce((select jsonb_agg(jsonb_build_object('user_id', p.user_id, 'count',
                  (select count(*) from occ join public.action_completions k on k.occurrence_id = occ.id
                    where k.user_id = p.user_id and k.done)))
                 from public.challenge_participants p where p.challenge_id = c.id), '[]'::jsonb))
$$;

create or replace function public.dc_challenge_met(c public.challenges) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select case when c.mode = 'cooperative' then (public.dc_challenge_progress(c)->>'total')::int >= c.goal_count
              else not exists (select 1 from jsonb_array_elements(public.dc_challenge_progress(c)->'per_user') e
                                where (e->>'count')::int < c.goal_count) end
$$;

create or replace function public.dc_challenge_check(p_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare c public.challenges;
begin
  select * into c from public.challenges where id = p_id for update;
  if c.state = 'active' and public.dc_challenge_met(c) then
    update public.challenges set state = 'completed', completed_at = now() where id = p_id;
    perform public.dc_grant_achievement(c.space_id, 'challenge_completed');
  end if;
end $$;

create or replace function public.dc_challenge_json(c public.challenges, p_uid uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('id', c.id, 'mine', c.author_id = p_uid, 'title', c.title, 'goal_count', c.goal_count,
    'starts_on', c.starts_on, 'ends_on', c.ends_on, 'zone', c.zone, 'mode', c.mode, 'revision', c.revision,
    'version', c.version,
    'state', case when c.state = 'active' and public.dc_local_today(c.zone) > c.ends_on then 'ended' else c.state end,
    'completed_at', c.completed_at,
    'participants', coalesce((select jsonb_agg(jsonb_build_object('me', p.user_id = p_uid, 'response', p.response,
                      'revision', p.revision)) from public.challenge_participants p where p.challenge_id = c.id), '[]'::jsonb),
    'progress', (select jsonb_build_object('total', (pr->>'total')::int,
                   'mine', coalesce((select (e->>'count')::int from jsonb_array_elements(pr->'per_user') e
                                      where (e->>'user_id')::uuid = p_uid), 0),
                   'partner', coalesce((select (e->>'count')::int from jsonb_array_elements(pr->'per_user') e
                                      where (e->>'user_id')::uuid <> p_uid), 0))
                 from (select public.dc_challenge_progress(c) pr) x),
    'steps', (select count(*) from public.actions a where a.context_type = 'challenge' and a.context_id = c.id
                and a.state <> 'cancelled'))
$$;

create or replace function public.save_challenge(
  p_id uuid, p_base_version integer, p_title text, p_goal_count integer, p_starts_on date, p_ends_on date, p_mode text
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  v_space uuid := public.dc_active_space_of(v_uid);
  v_partner uuid := public.dc_partner_of(v_uid);
  v_title text := public.dc_clean_text(coalesce(p_title, ''));
  c public.challenges;
begin
  if char_length(v_title) not between 1 and 100 then perform public.dc_raise('invalid_title'); end if;
  if p_goal_count is null or p_goal_count not between 1 and 1000 or p_starts_on is null or p_ends_on is null
     or p_ends_on < p_starts_on or p_mode not in ('cooperative', 'individual') then
    perform public.dc_raise('invalid_challenge');
  end if;
  if v_space is null then return jsonb_build_object('status', 'bond_not_active'); end if;
  select * into c from public.challenges where id = p_id for update;
  if c.id is null then
    if p_base_version is not null then perform public.dc_raise('not_found'); end if;
    insert into public.challenges(id, space_id, author_id, title, goal_count, starts_on, ends_on, zone, mode)
    values (p_id, v_space, v_uid, v_title, p_goal_count, p_starts_on, p_ends_on, public.dc_my_zone(), p_mode)
    returning * into c;
    insert into public.challenge_participants values (p_id, v_uid, 1, 'accepted'), (p_id, v_partner, 1, 'invited');
    perform public.dc_enqueue_notification(v_partner, v_space, 'action', p_id, null, now(), now() + interval '3 days');
  else
    if c.author_id <> v_uid or c.space_id <> v_space then perform public.dc_raise('not_found'); end if;
    if p_base_version is null then
      return jsonb_build_object('status', 'ok', 'duplicate', true, 'challenge', public.dc_challenge_json(c, v_uid));
    end if;
    if c.state in ('completed', 'cancelled') then return jsonb_build_object('status', 'closed'); end if;
    if p_base_version <> c.version then
      return jsonb_build_object('status', 'version_conflict', 'challenge', public.dc_challenge_json(c, v_uid));
    end if;
    -- Toda mudança de meta, prazo ou modo pede novo aceite: a meta aceita não sobe em silêncio.
    update public.challenges set title = v_title, goal_count = p_goal_count, starts_on = p_starts_on, ends_on = p_ends_on,
      mode = p_mode, revision = revision + 1, version = version + 1, state = 'proposed'
     where id = p_id returning * into c;
    update public.challenge_participants set revision = c.revision,
      response = case when user_id = v_uid then 'accepted' else 'invited' end where challenge_id = p_id;
  end if;
  return jsonb_build_object('status', 'ok', 'challenge', public.dc_challenge_json(c, v_uid));
end $$;

create or replace function public.respond_challenge(p_id uuid, p_revision integer, p_accept boolean) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  c public.challenges;
begin
  select * into c from public.challenges where id = p_id for update;
  if c.id is null or not public.dc_is_active_member(c.space_id, v_uid) then perform public.dc_raise('not_found'); end if;
  if c.state <> 'proposed' then return jsonb_build_object('status', 'closed', 'challenge', public.dc_challenge_json(c, v_uid)); end if;
  if p_revision is distinct from c.revision then
    return jsonb_build_object('status', 'version_conflict', 'challenge', public.dc_challenge_json(c, v_uid));
  end if;
  update public.challenge_participants set response = case when p_accept then 'accepted' else 'declined' end, revision = c.revision
   where challenge_id = p_id and user_id = v_uid;
  if not exists (select 1 from public.challenge_participants where challenge_id = p_id and (response <> 'accepted' or revision <> c.revision)) then
    update public.challenges set state = 'active', version = version + 1 where id = p_id;
  end if;
  select * into c from public.challenges where id = p_id;
  return jsonb_build_object('status', 'ok', 'challenge', public.dc_challenge_json(c, v_uid));
end $$;

create or replace function public.cancel_challenge(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := public.dc_require_user();
begin
  update public.challenges set state = 'cancelled', version = version + 1
   where id = p_id and public.dc_is_active_member(space_id, v_uid) and state in ('proposed', 'active');
  return jsonb_build_object('status', 'ok');
end $$;

create or replace function public.list_challenges() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(public.dc_challenge_json(c, auth.uid()) order by (c.state in ('completed', 'cancelled')), c.ends_on), '[]'::jsonb)
  from public.challenges c where c.space_id = public.dc_active_space_of(auth.uid()) and c.state <> 'cancelled'
$$;

-- ===========================================================================
-- Recompensas combinadas: aceite dos dois, um resgate por acordo, sem gastar XP nem comprar.
-- ===========================================================================
create table public.reward_agreements (
  id uuid primary key,
  space_id uuid not null references public.couple_spaces(id),
  proposer_id uuid not null references public.profiles(id),
  title text not null check (char_length(title) between 1 and 100),
  note text check (note is null or char_length(note) <= 500),
  condition_kind text not null check (condition_kind in ('none', 'xp_total', 'challenge')),
  condition_value integer,
  challenge_id uuid references public.challenges(id),
  revision integer not null default 1,
  state text not null default 'proposed' check (state in ('proposed', 'available', 'redeemed', 'cancelled')),
  claim_id uuid unique,
  redeemed_by uuid references public.profiles(id),
  redeemed_at timestamptz,
  version integer not null default 1,
  created_at timestamptz not null default now()
);

create table public.reward_acceptances (
  agreement_id uuid not null references public.reward_agreements(id),
  user_id uuid not null references public.profiles(id),
  revision integer not null,
  primary key (agreement_id, user_id)
);

create or replace function public.dc_space_xp(p_space uuid, p_user uuid default null) returns integer
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(sum(delta), 0)::int from public.xp_ledger where space_id = p_space and (p_user is null or user_id = p_user)
$$;

create or replace function public.dc_reward_met(r public.reward_agreements) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select case r.condition_kind
    when 'none' then true
    when 'xp_total' then public.dc_space_xp(r.space_id) >= coalesce(r.condition_value, 0)
    else exists (select 1 from public.challenges c where c.id = r.challenge_id and c.state = 'completed') end
$$;

create or replace function public.dc_reward_json(r public.reward_agreements, p_uid uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('id', r.id, 'mine', r.proposer_id = p_uid, 'title', r.title, 'note', r.note,
    'condition_kind', r.condition_kind, 'condition_value', r.condition_value, 'challenge_id', r.challenge_id,
    'challenge_title', (select title from public.challenges where id = r.challenge_id),
    'revision', r.revision, 'state', r.state, 'version', r.version, 'redeemed_at', r.redeemed_at,
    'redeemed_by_me', r.redeemed_by = p_uid,
    'i_accepted', exists (select 1 from public.reward_acceptances where agreement_id = r.id and user_id = p_uid and revision = r.revision),
    'partner_accepted', exists (select 1 from public.reward_acceptances where agreement_id = r.id and user_id <> p_uid and revision = r.revision),
    'condition_met', public.dc_reward_met(r),
    -- Correção depois do resgate: sinaliza para revisão, não desfaz a experiência.
    'needs_review', r.state = 'redeemed' and not public.dc_reward_met(r))
$$;

create or replace function public.propose_reward(
  p_id uuid, p_title text, p_note text, p_condition_kind text, p_condition_value integer, p_challenge_id uuid
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  v_space uuid := public.dc_active_space_of(v_uid);
  v_title text := public.dc_clean_text(coalesce(p_title, ''));
  r public.reward_agreements;
begin
  if char_length(v_title) not between 1 and 100 then perform public.dc_raise('invalid_title'); end if;
  if v_space is null then return jsonb_build_object('status', 'bond_not_active'); end if;
  if p_condition_kind not in ('none', 'xp_total', 'challenge')
     or (p_condition_kind = 'xp_total' and coalesce(p_condition_value, 0) <= 0)
     or (p_condition_kind = 'challenge' and not exists (select 1 from public.challenges where id = p_challenge_id and space_id = v_space)) then
    perform public.dc_raise('invalid_reward');
  end if;
  select * into r from public.reward_agreements where id = p_id;
  if r.id is null then
    insert into public.reward_agreements(id, space_id, proposer_id, title, note, condition_kind, condition_value, challenge_id)
    values (p_id, v_space, v_uid, v_title, nullif(public.dc_clean_text(coalesce(p_note, '')), ''), p_condition_kind,
            case when p_condition_kind = 'xp_total' then p_condition_value end,
            case when p_condition_kind = 'challenge' then p_challenge_id end)
    returning * into r;
    insert into public.reward_acceptances values (p_id, v_uid, 1);
  elsif r.proposer_id <> v_uid then perform public.dc_raise('not_found');
  end if;
  return jsonb_build_object('status', 'ok', 'reward', public.dc_reward_json(r, v_uid));
end $$;

create or replace function public.accept_reward(p_id uuid, p_revision integer) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  r public.reward_agreements;
begin
  select * into r from public.reward_agreements where id = p_id for update;
  if r.id is null or not public.dc_is_active_member(r.space_id, v_uid) then perform public.dc_raise('not_found'); end if;
  if r.state <> 'proposed' then return jsonb_build_object('status', 'ok', 'reward', public.dc_reward_json(r, v_uid)); end if;
  if p_revision is distinct from r.revision then return jsonb_build_object('status', 'version_conflict'); end if;
  insert into public.reward_acceptances values (p_id, v_uid, r.revision)
  on conflict (agreement_id, user_id) do update set revision = excluded.revision;
  if (select count(*) from public.reward_acceptances where agreement_id = p_id and revision = r.revision) = 2 then
    update public.reward_agreements set state = 'available', version = version + 1 where id = p_id;
  end if;
  select * into r from public.reward_agreements where id = p_id;
  return jsonb_build_object('status', 'ok', 'reward', public.dc_reward_json(r, v_uid));
end $$;

create or replace function public.claim_reward(p_id uuid, p_claim_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  r public.reward_agreements;
begin
  select * into r from public.reward_agreements where id = p_id for update;
  if r.id is null or not public.dc_is_active_member(r.space_id, v_uid) then perform public.dc_raise('not_found'); end if;
  if r.state = 'redeemed' then
    return jsonb_build_object('status', case when r.claim_id = p_claim_id then 'ok' else 'already_redeemed' end,
                              'reward', public.dc_reward_json(r, v_uid));
  end if;
  if r.state <> 'available' then return jsonb_build_object('status', 'not_available'); end if;
  if not public.dc_reward_met(r) then return jsonb_build_object('status', 'condition_not_met'); end if;
  update public.reward_agreements set state = 'redeemed', claim_id = p_claim_id, redeemed_by = v_uid, redeemed_at = now(),
    version = version + 1 where id = p_id returning * into r;
  perform public.dc_grant_achievement(r.space_id, 'reward_redeemed');
  return jsonb_build_object('status', 'ok', 'reward', public.dc_reward_json(r, v_uid));
end $$;

create or replace function public.cancel_reward(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := public.dc_require_user();
begin
  update public.reward_agreements set state = 'cancelled', version = version + 1
   where id = p_id and public.dc_is_active_member(space_id, v_uid) and state in ('proposed', 'available');
  return jsonb_build_object('status', 'ok');
end $$;

create or replace function public.list_rewards() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(public.dc_reward_json(r, auth.uid()) order by (r.state = 'redeemed'), r.created_at desc), '[]'::jsonb)
  from public.reward_agreements r where r.space_id = public.dc_active_space_of(auth.uid()) and r.state <> 'cancelled'
$$;

-- Preferência individual: usar tarefas sem linguagem de jogo.
alter table public.profiles add column show_game boolean not null default true;

create or replace function public.set_show_game(p_on boolean) returns jsonb
language sql security definer set search_path = public, pg_temp as $$
  update public.profiles set show_game = coalesce(p_on, true), updated_at = now() where id = auth.uid();
  select jsonb_build_object('status', 'ok', 'show_game', coalesce(p_on, true));
$$;

create or replace function public.my_progress() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  v_space uuid := public.dc_active_space_of(v_uid);
  pol public.reward_policies;
begin
  if v_space is null then return null; end if;
  pol := public.dc_policy(v_space);
  return jsonb_build_object(
    'show_game', (select show_game from public.profiles where id = v_uid),
    'policy', jsonb_build_object('version', pol.policy_version, 'xp_per_occurrence', pol.xp_per_occurrence,
                                 'daily_cap', pol.daily_cap, 'zone', pol.zone),
    'xp_me', public.dc_space_xp(v_space, v_uid),
    'xp_partner', public.dc_space_xp(v_space, public.dc_partner_of(v_uid)),
    'xp_couple', public.dc_space_xp(v_space),
    'slots_today', (select count(*) from public.xp_entitlements where user_id = v_uid and space_id = v_space
                     and slot is not null and award_day = (now() at time zone pol.zone)::date),
    'achievements', coalesce((select jsonb_agg(jsonb_build_object('key', key, 'achieved_at', achieved_at) order by achieved_at)
                              from public.achievements where space_id = v_space), '[]'::jsonb));
end $$;

-- ===========================================================================
-- Avisos: novas categorias, sempre com texto genérico (nunca título de surpresa).
-- ===========================================================================
alter table public.notification_intents drop constraint notification_intents_category_check;
alter table public.notification_intents add constraint notification_intents_category_check
  check (category in ('moment', 'plan_proposed', 'plan_confirmed', 'plan_cancelled', 'plan_reminder', 'status',
                      'question', 'action', 'gift', 'letter'));

-- ===========================================================================
-- Permissões
-- ===========================================================================
alter table public.wish_items enable row level security;
alter table public.wish_interests enable row level security;
alter table public.wish_plans enable row level security;
alter table public.gift_preparations enable row level security;
alter table public.gift_reveals enable row level security;
alter table public.actions enable row level security;
alter table public.action_participants enable row level security;
alter table public.action_occurrences enable row level security;
alter table public.action_completions enable row level security;
alter table public.action_items enable row level security;
alter table public.action_notes enable row level security;
alter table public.reward_policies enable row level security;
alter table public.xp_entitlements enable row level security;
alter table public.xp_ledger enable row level security;
alter table public.achievements enable row level security;
alter table public.challenges enable row level security;
alter table public.challenge_participants enable row level security;
alter table public.reward_agreements enable row level security;
alter table public.reward_acceptances enable row level security;

do $$
declare f record;
begin
  -- Nada novo é executável por padrão; abaixo, só os comandos públicos.
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.proname in (
              'dc_raise', 'dc_https_ok', 'dc_local_today', 'dc_my_zone', 'dc_wish_readable', 'dc_wish_json', 'save_wish',
              'list_wishes', 'set_wish_interest', 'set_wish_state', 'delete_wish', 'propose_plan_from_wish', 'quick_ideas',
              'dc_gift_json', 'save_gift', 'list_gifts', 'reveal_gift', 'list_reveals', 'dc_action_readable',
              'dc_action_for_change', 'dc_action_recompute_state', 'dc_generate_occurrences', 'dc_generate_all_occurrences',
              'dc_action_json', 'save_action', 'respond_participation', 'dc_policy', 'dc_grant_achievement', 'dc_xp_award',
              'dc_xp_reverse', 'dc_occurrence_settle', 'set_completion', 'skip_occurrence', 'pause_ritual', 'cancel_action',
              'add_action_item', 'set_action_item', 'add_action_note', 'list_actions', 'dc_challenge_progress',
              'dc_challenge_met', 'dc_challenge_check', 'dc_challenge_json', 'save_challenge', 'respond_challenge',
              'cancel_challenge', 'list_challenges', 'dc_space_xp', 'dc_reward_met', 'dc_reward_json', 'propose_reward',
              'accept_reward', 'claim_reward', 'cancel_reward', 'list_rewards', 'set_show_game', 'my_progress')
  loop
    execute format('revoke execute on function %s from public', f.sig);
  end loop;
end $$;

grant execute on function
  public.save_wish(uuid, integer, text, text, text, text, text, text, numeric, text, integer, text, smallint),
  public.list_wishes(boolean), public.set_wish_interest(uuid, boolean), public.set_wish_state(uuid, text),
  public.delete_wish(uuid),
  public.propose_plan_from_wish(uuid, uuid, text, text, date, time, text, integer, text, text, text),
  public.quick_ideas(integer, text, smallint),
  public.save_gift(uuid, integer, text, text, uuid, text), public.list_gifts(), public.reveal_gift(uuid, uuid, text, text),
  public.list_reveals(),
  public.save_action(uuid, integer, text, text, text, text, text, text, date, text, smallint[], date, date, text, uuid),
  public.respond_participation(uuid, integer, boolean), public.set_completion(uuid, integer, boolean),
  public.skip_occurrence(uuid, boolean), public.pause_ritual(uuid, boolean), public.cancel_action(uuid),
  public.add_action_item(uuid, uuid, text), public.set_action_item(uuid, boolean, boolean),
  public.add_action_note(uuid, uuid, text, text), public.list_actions(text, text, uuid),
  public.save_challenge(uuid, integer, text, integer, date, date, text), public.respond_challenge(uuid, integer, boolean),
  public.cancel_challenge(uuid), public.list_challenges(),
  public.propose_reward(uuid, text, text, text, integer, uuid), public.accept_reward(uuid, integer),
  public.claim_reward(uuid, uuid), public.cancel_reward(uuid), public.list_rewards(),
  public.set_show_game(boolean), public.my_progress()
to authenticated;
-- dc_raise/dc_https_ok são usados em CHECK e por funções definer: sem efeito colateral.
grant execute on function public.dc_raise(text), public.dc_https_ok(text), public.dc_local_today(text) to authenticated;
