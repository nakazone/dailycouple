-- DailyCouple, etapa E2 ("tempo juntos"): planos e revisões (RF06, AC11-AC18).
--
-- Modelo
-- * Um plano tem no máximo uma revisão confirmada e uma proposta pendente ao mesmo tempo.
-- * Revisões são imutáveis. Quem propõe concorda com a própria revisão; a outra pessoa aceita
--   ou recusa AQUELA revisão (pelo id). Aceitar uma revisão que já não é a pendente dá conflito.
-- * Horário marcado vira um instante (timestamptz) calculado no servidor a partir de data,
--   hora e fuso de origem. Visita por data guarda só a data e o fuso de referência: nunca uma
--   meia-noite inventada.
-- * Nada é aceito por silêncio ou prazo; passar da data não marca o encontro como realizado.

insert into public.app_settings(key, value) values
  ('plan_min_lead_minutes', '5'),
  ('plan_min_duration_minutes', '15'),
  ('plan_max_duration_minutes', '240')
on conflict (key) do nothing;

create type public.plan_kind as enum ('remote', 'in_person');
create type public.plan_state as enum ('proposed', 'confirmed', 'declined', 'cancelled');

create table public.plans (
  id uuid primary key,                        -- gerado pelo app (idempotência da criação)
  space_id uuid not null references public.couple_spaces(id),
  created_by uuid not null references public.profiles(id),
  state public.plan_state not null default 'proposed',
  confirmed_revision_id uuid,
  pending_revision_id uuid,
  version integer not null default 1,         -- base para mudanças concorrentes
  created_at timestamptz not null default now(),
  cancelled_at timestamptz,
  cancelled_by uuid references public.profiles(id)
);
create index plans_space on public.plans(space_id);

create table public.plan_revisions (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.plans(id),
  rev_no integer not null,
  proposer_id uuid not null references public.profiles(id),
  kind public.plan_kind not null,
  activity text not null check (char_length(activity) between 1 and 120),
  -- Com horário: instante + fuso de origem + duração.
  starts_at timestamptz,
  origin_zone text,
  duration_minutes integer,
  -- Só data (visita presencial): data local + fuso de referência do reencontro.
  local_date date,
  ref_zone text,
  link text check (link is null or link ~ '^https://[^\s]+$'),
  note text check (note is null or char_length(note) <= 500),
  content_hash bytea not null,
  created_at timestamptz not null default now(),
  unique (plan_id, rev_no),
  check ((starts_at is not null and origin_zone is not null and duration_minutes is not null and local_date is null)
      or (starts_at is null and local_date is not null and ref_zone is not null and kind = 'in_person'))
);

alter table public.plans
  add constraint plans_confirmed_fk foreign key (confirmed_revision_id) references public.plan_revisions(id),
  add constraint plans_pending_fk foreign key (pending_revision_id) references public.plan_revisions(id);

create table public.plan_responses (
  revision_id uuid not null references public.plan_revisions(id),
  user_id uuid not null references public.profiles(id),
  response text not null check (response in ('accept', 'decline')),
  responded_at timestamptz not null default now(),
  primary key (revision_id, user_id)
);

-- ---------------------------------------------------------------------------
-- Horário de parede -> instante, sem deslocamento silencioso (AC13).
-- ---------------------------------------------------------------------------
create or replace function public.dc_resolve_wall(p_local timestamp, p_zone text)
returns jsonb
language plpgsql stable as $$
declare
  t timestamptz := p_local at time zone p_zone;
  c timestamptz;
  found_other timestamptz;
begin
  if (t at time zone p_zone) <> p_local then
    -- Postgres empurra o horário pulado para frente; sugerimos, mas exigimos escolha.
    return jsonb_build_object('status', 'nonexistent', 'suggestion', t);
  end if;
  foreach c in array array[t - interval '1 hour', t + interval '1 hour', t - interval '30 minutes', t + interval '30 minutes'] loop
    if (c at time zone p_zone) = p_local then found_other := c; exit; end if;
  end loop;
  if found_other is not null then
    return jsonb_build_object('status', 'ambiguous', 'earlier', least(t, found_other), 'later', greatest(t, found_other));
  end if;
  return jsonb_build_object('status', 'ok', 'instant', t);
end $$;

create or replace function public.dc_valid_zone(p text) returns boolean
language sql stable as $$
  select p like '%/%' and exists (select 1 from pg_timezone_names where name = p)
$$;

-- Valida os campos e devolve a linha de revisão (ainda sem plan_id/rev_no) ou um status.
-- p_occurrence resolve horário repetido: 'earlier' ou 'later'.
create or replace function public.dc_build_revision(
  p_kind text, p_activity text, p_local_date date, p_local_time time, p_zone text,
  p_duration_minutes integer, p_link text, p_note text, p_occurrence text
) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_activity text := public.dc_clean_name(coalesce(p_activity, ''));
  v_note text := nullif(public.dc_clean_text(coalesce(p_note, '')), '');
  v_link text := nullif(btrim(coalesce(p_link, '')), '');
  r jsonb;
  v_start timestamptz;
begin
  if p_kind not in ('remote', 'in_person') then return jsonb_build_object('status', 'invalid_kind'); end if;
  if char_length(v_activity) = 0 or char_length(v_activity) > 120 then return jsonb_build_object('status', 'invalid_activity'); end if;
  if p_local_date is null then return jsonb_build_object('status', 'invalid_date'); end if;
  if not public.dc_valid_zone(p_zone) then return jsonb_build_object('status', 'invalid_time_zone'); end if;
  if v_link is not null and (p_kind <> 'remote' or v_link !~ '^https://[^\s]+$' or char_length(v_link) > 500) then
    return jsonb_build_object('status', 'invalid_link');
  end if;
  if v_note is not null and char_length(v_note) > 500 then return jsonb_build_object('status', 'invalid_note'); end if;

  if p_local_time is null then
    -- Visita por data: só presencial; não pode começar antes de hoje no fuso de referência.
    if p_kind <> 'in_person' then return jsonb_build_object('status', 'time_required'); end if;
    if p_local_date < (now() at time zone p_zone)::date then return jsonb_build_object('status', 'in_past'); end if;
    return jsonb_build_object('status', 'ok', 'kind', p_kind, 'activity', v_activity, 'local_date', p_local_date,
      'ref_zone', p_zone, 'link', v_link, 'note', v_note);
  end if;

  if p_duration_minutes is null
     or p_duration_minutes < public.dc_setting_int('plan_min_duration_minutes')
     or p_duration_minutes > public.dc_setting_int('plan_max_duration_minutes') then
    return jsonb_build_object('status', 'invalid_duration');
  end if;
  r := public.dc_resolve_wall(p_local_date + p_local_time, p_zone);
  if r->>'status' = 'nonexistent' then return r; end if;
  if r->>'status' = 'ambiguous' then
    if p_occurrence = 'earlier' then v_start := (r->>'earlier')::timestamptz;
    elsif p_occurrence = 'later' then v_start := (r->>'later')::timestamptz;
    else return r; end if;
  else
    v_start := (r->>'instant')::timestamptz;
  end if;
  if v_start < now() + (public.dc_setting_int('plan_min_lead_minutes') * interval '1 minute') then
    return jsonb_build_object('status', 'in_past');
  end if;
  return jsonb_build_object('status', 'ok', 'kind', p_kind, 'activity', v_activity, 'starts_at', v_start,
    'origin_zone', p_zone, 'duration_minutes', p_duration_minutes, 'link', v_link, 'note', v_note);
end $$;

create or replace function public.dc_insert_revision(p_plan uuid, p_user uuid, b jsonb) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id uuid;
begin
  insert into public.plan_revisions(plan_id, rev_no, proposer_id, kind, activity, starts_at, origin_zone,
      duration_minutes, local_date, ref_zone, link, note, content_hash)
  values (p_plan, coalesce((select max(rev_no) from public.plan_revisions where plan_id = p_plan), 0) + 1, p_user,
      (b->>'kind')::public.plan_kind, b->>'activity', (b->>'starts_at')::timestamptz, b->>'origin_zone',
      (b->>'duration_minutes')::int, (b->>'local_date')::date, b->>'ref_zone', b->>'link', b->>'note',
      public.dc_hash((b - 'status')::text))
  returning id into v_id;
  -- Quem propõe concorda com a própria revisão.
  insert into public.plan_responses(revision_id, user_id, response) values (v_id, p_user, 'accept');
  return v_id;
end $$;

-- Uma revisão ainda está no futuro? (aceite exige início futuro segundo o servidor)
create or replace function public.dc_revision_is_future(p_rev uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select case when r.starts_at is not null then r.starts_at > now()
              else r.local_date >= (now() at time zone r.ref_zone)::date end
  from public.plan_revisions r where r.id = p_rev
$$;

create or replace function public.dc_plan_json(p_plan uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'id', p.id, 'state', p.state, 'version', p.version, 'created_by', p.created_by, 'created_at', p.created_at,
    'cancelled_at', p.cancelled_at, 'cancelled_by', p.cancelled_by,
    'confirmed', (select to_jsonb(r) - 'content_hash' from public.plan_revisions r where r.id = p.confirmed_revision_id),
    'pending', (select to_jsonb(r) - 'content_hash' from public.plan_revisions r where r.id = p.pending_revision_id),
    'latest', (select to_jsonb(r) - 'content_hash' from public.plan_revisions r where r.plan_id = p.id order by rev_no desc limit 1))
  from public.plans p where p.id = p_plan
$$;

-- ---------------------------------------------------------------------------
-- Operações
-- ---------------------------------------------------------------------------
create or replace function public.propose_plan(
  p_id uuid, p_space_id uuid, p_kind text, p_activity text, p_local_date date, p_local_time time,
  p_zone text, p_duration_minutes integer default null, p_link text default null, p_note text default null,
  p_occurrence text default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  b jsonb;
  v_existing public.plans;
  v_rev uuid;
begin
  b := public.dc_build_revision(p_kind, p_activity, p_local_date, p_local_time, p_zone,
         p_duration_minutes, p_link, p_note, p_occurrence);

  select * into v_existing from public.plans where id = p_id for update;
  if v_existing.id is not null then
    if v_existing.created_by <> v_uid then raise exception using errcode = 'P0001', message = 'dc:id_conflict'; end if;
    -- Retry da mesma criação: devolve o plano original.
    return jsonb_build_object('status', 'ok', 'duplicate', true, 'plan', public.dc_plan_json(p_id));
  end if;
  if not public.dc_is_active_member(p_space_id, v_uid) then
    return jsonb_build_object('status', 'bond_not_active');
  end if;
  if b->>'status' <> 'ok' then return b; end if;

  insert into public.plans(id, space_id, created_by) values (p_id, p_space_id, v_uid);
  v_rev := public.dc_insert_revision(p_id, v_uid, b);
  update public.plans set pending_revision_id = v_rev where id = p_id;
  return jsonb_build_object('status', 'ok', 'duplicate', false, 'plan', public.dc_plan_json(p_id));
end $$;

-- Sugerir alteração ou alternativa. Num plano confirmado, o acordo vigente continua valendo
-- até a outra pessoa aceitar (AC15). p_base_version evita sobrescrever mudança concorrente.
create or replace function public.propose_change(
  p_plan_id uuid, p_base_version integer, p_kind text, p_activity text, p_local_date date, p_local_time time,
  p_zone text, p_duration_minutes integer default null, p_link text default null, p_note text default null,
  p_occurrence text default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  p public.plans;
  b jsonb;
  v_rev uuid;
begin
  select * into p from public.plans where id = p_plan_id for update;
  if p.id is null or not public.dc_is_active_member(p.space_id, v_uid) then
    return jsonb_build_object('status', 'unavailable');
  end if;
  if p.version <> p_base_version then
    return jsonb_build_object('status', 'conflict', 'plan', public.dc_plan_json(p.id));
  end if;
  if p.state in ('cancelled') then return jsonb_build_object('status', 'cancelled', 'plan', public.dc_plan_json(p.id)); end if;
  if p.state = 'confirmed' and not public.dc_revision_is_future(p.confirmed_revision_id) then
    return jsonb_build_object('status', 'past', 'plan', public.dc_plan_json(p.id));
  end if;

  b := public.dc_build_revision(p_kind, p_activity, p_local_date, p_local_time, p_zone,
         p_duration_minutes, p_link, p_note, p_occurrence);
  if b->>'status' <> 'ok' then return b; end if;

  v_rev := public.dc_insert_revision(p.id, v_uid, b);
  update public.plans
     set pending_revision_id = v_rev,
         state = (case when confirmed_revision_id is null then 'proposed' else 'confirmed' end)::public.plan_state,
         version = version + 1
   where id = p.id;
  return jsonb_build_object('status', 'ok', 'plan', public.dc_plan_json(p.id));
end $$;

-- Responder a UMA revisão (AC14): se não é mais a pendente, conflito com a proposta atual.
create or replace function public.respond_plan(p_revision_id uuid, p_response text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  r public.plan_revisions;
  p public.plans;
begin
  if p_response not in ('accept', 'decline') then raise exception using errcode = 'P0001', message = 'dc:invalid_response'; end if;
  select * into r from public.plan_revisions where id = p_revision_id;
  if r.id is null then return jsonb_build_object('status', 'unavailable'); end if;
  select * into p from public.plans where id = r.plan_id for update;
  if not public.dc_is_active_member(p.space_id, v_uid) then return jsonb_build_object('status', 'unavailable'); end if;
  if p.state = 'cancelled' then return jsonb_build_object('status', 'cancelled', 'plan', public.dc_plan_json(p.id)); end if;
  if p.pending_revision_id is distinct from p_revision_id then
    return jsonb_build_object('status', 'conflict', 'plan', public.dc_plan_json(p.id));
  end if;
  if r.proposer_id = v_uid then raise exception using errcode = 'P0001', message = 'dc:own_proposal'; end if;

  if p_response = 'accept' then
    if not public.dc_revision_is_future(r.id) then
      -- Não aceitar silenciosamente um encontro passado (AC17): ofereça propor outra data.
      return jsonb_build_object('status', 'past', 'plan', public.dc_plan_json(p.id));
    end if;
    insert into public.plan_responses(revision_id, user_id, response) values (r.id, v_uid, 'accept')
    on conflict (revision_id, user_id) do update set response = 'accept', responded_at = now();
    update public.plans
       set confirmed_revision_id = r.id, pending_revision_id = null, state = 'confirmed', version = version + 1
     where id = p.id;
  else
    insert into public.plan_responses(revision_id, user_id, response) values (r.id, v_uid, 'decline')
    on conflict (revision_id, user_id) do update set response = 'decline', responded_at = now();
    -- Recusar uma remarcação preserva o acordo anterior; sem acordo, o plano fica recusado.
    update public.plans
       set pending_revision_id = null,
           state = (case when confirmed_revision_id is null then 'declined' else 'confirmed' end)::public.plan_state,
           version = version + 1
     where id = p.id;
  end if;
  return jsonb_build_object('status', 'ok', 'plan', public.dc_plan_json(p.id));
end $$;

-- Qualquer membro cancela um plano ainda não passado. Invalida acordo e proposta.
create or replace function public.cancel_plan(p_plan_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  p public.plans;
begin
  select * into p from public.plans where id = p_plan_id for update;
  if p.id is null or not public.dc_is_active_member(p.space_id, v_uid) then return jsonb_build_object('status', 'unavailable'); end if;
  if p.state = 'cancelled' then return jsonb_build_object('status', 'ok', 'plan', public.dc_plan_json(p.id)); end if;
  update public.plans
     set state = 'cancelled', cancelled_at = now(), cancelled_by = v_uid, pending_revision_id = null, version = version + 1
   where id = p.id;
  -- E3: invalidar lembretes agendados deste plano aqui.
  return jsonb_build_object('status', 'ok', 'plan', public.dc_plan_json(p.id));
end $$;

-- Planos do espaço ativo. "Passado" é calculado; não significa que aconteceu.
create or replace function public.list_plans() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(public.dc_plan_json(p.id) || jsonb_build_object(
           'is_past', not public.dc_revision_is_future(coalesce(p.confirmed_revision_id, p.pending_revision_id,
              (select id from public.plan_revisions r where r.plan_id = p.id order by rev_no desc limit 1))))
         order by p.created_at desc), '[]'::jsonb)
  from public.plans p
  where p.space_id = public.dc_active_space_of(auth.uid())
$$;

-- Hoje: próximo plano confirmado com horário; senão, a próxima visita confirmada por data.
create or replace function public.next_plan() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select public.dc_plan_json(x.id) from (
    select p.id, r.starts_at, r.local_date
    from public.plans p join public.plan_revisions r on r.id = p.confirmed_revision_id
    where p.space_id = public.dc_active_space_of(auth.uid()) and p.state = 'confirmed'
      and public.dc_revision_is_future(r.id)
    order by (r.starts_at is null), r.starts_at, r.local_date
    limit 1) x
$$;

-- Prévia da conversão para a outra pessoa antes de enviar (S11).
create or replace function public.preview_wall_time(p_local_date date, p_local_time time, p_zone text) returns jsonb
language sql stable as $$
  select case when public.dc_valid_zone(p_zone) then public.dc_resolve_wall(p_local_date + p_local_time, p_zone)
              else jsonb_build_object('status', 'invalid_time_zone') end
$$;

-- Encerrar vínculo também cancela os planos do espaço.
create or replace function public.dc_cancel_space_plans() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.state = 'ended' and old.state <> 'ended' then
    update public.plans set state = 'cancelled', cancelled_at = now(), cancelled_by = new.ended_by,
           pending_revision_id = null, version = version + 1
     where space_id = new.id and state in ('proposed', 'confirmed');
  end if;
  return new;
end $$;
create trigger couple_spaces_cancel_plans after update of state on public.couple_spaces
  for each row execute function public.dc_cancel_space_plans();

-- RLS e permissões
alter table public.plans enable row level security;
alter table public.plan_revisions enable row level security;
alter table public.plan_responses enable row level security;
create policy plans_space on public.plans for select to authenticated
  using (public.dc_is_active_member(space_id, auth.uid()));
create policy plan_revisions_space on public.plan_revisions for select to authenticated
  using (exists (select 1 from public.plans p where p.id = plan_id and public.dc_is_active_member(p.space_id, auth.uid())));
create policy plan_responses_space on public.plan_responses for select to authenticated
  using (exists (select 1 from public.plan_revisions r join public.plans p on p.id = r.plan_id
                 where r.id = revision_id and public.dc_is_active_member(p.space_id, auth.uid())));
grant select on public.plans, public.plan_revisions, public.plan_responses to authenticated;

revoke execute on all functions in schema public from public;
grant execute on function
  public.propose_plan(uuid, uuid, text, text, date, time, text, integer, text, text, text),
  public.propose_change(uuid, integer, text, text, date, time, text, integer, text, text, text),
  public.respond_plan(uuid, text), public.cancel_plan(uuid), public.list_plans(), public.next_plan(),
  public.preview_wall_time(date, time, text)
to authenticated;
-- Reafirma as permissões da E1 (o revoke acima alcança todas as funções do esquema).
grant execute on function
  public.save_profile(text, text, text, text, text),
  public.save_notification_prefs(boolean, boolean, boolean),
  public.create_invite(), public.revoke_invite(), public.preview_invite(text),
  public.claim_invite(text), public.pending_claim(), public.confirm_pairing(uuid),
  public.decline_claim(uuid), public.end_space(uuid), public.my_space(),
  public.register_media(uuid, uuid), public.publish_moment(uuid, uuid, text, uuid),
  public.delete_moment(uuid), public.set_reaction(uuid, boolean, integer),
  public.list_moments(bigint, int), public.sync_moments(bigint), public.app_limits(),
  public.dc_is_active_member(uuid, uuid), public.dc_partner_of(uuid), public.dc_active_space_of(uuid),
  public.dc_can_upload_object(text), public.dc_can_read_object(text)
to authenticated;
