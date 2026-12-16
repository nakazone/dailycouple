-- E3 - Continuidade: avisos (RF08), exportação e exclusão de conta (RF09) e
-- "melhor hora para conversar" (janela em que cada pessoa costuma estar acordada).
-- Atenção: não usar "revoke ... on all functions" aqui; cada função nova de serviço
-- tem o execute revogado de public individualmente, no fim do arquivo.

-- ---------------------------------------------------------------------------
-- Perfil: janela acordada, silêncio de avisos e exclusão
-- ---------------------------------------------------------------------------
alter table public.profiles
  add column awake_from smallint not null default 480 check (awake_from between 0 and 1439),   -- 08:00
  add column awake_to smallint not null default 1380 check (awake_to between 0 and 1439),      -- 23:00
  add column quiet_from smallint not null default 1320 check (quiet_from between 0 and 1439),  -- 22:00
  add column quiet_to smallint not null default 480 check (quiet_to between 0 and 1439),       -- 08:00
  add column deleted_at timestamptz;

create or replace function public.save_day_window(p_awake_from integer, p_awake_to integer) returns public.profiles
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_row public.profiles;
begin
  if p_awake_from is null or p_awake_to is null or p_awake_from not between 0 and 1439
     or p_awake_to not between 0 and 1439 or p_awake_from = p_awake_to then
    raise exception using errcode = 'P0001', message = 'dc:invalid_window';
  end if;
  update public.profiles set awake_from = p_awake_from, awake_to = p_awake_to, updated_at = now()
   where id = public.dc_require_user() returning * into v_row;
  if v_row.id is null then raise exception using errcode = 'P0001', message = 'dc:profile_required'; end if;
  return v_row;
end $$;

-- O parceiro também precisa da janela dele para calcular a melhor hora.
create or replace function public.my_space() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  with me as (select auth.uid() as uid),
  active as (
    select s.id, s.activated_at, s.version from public.couple_spaces s
    join public.space_members m on m.space_id = s.id
    where m.user_id = (select uid from me) and m.state = 'active' and s.state = 'active'),
  waiting as (
    select s.id, s.state from public.couple_spaces s
    join public.space_members m on m.space_id = s.id
    where m.user_id = (select uid from me) and m.state = 'pending')
  select case
    when exists (select 1 from active) then (
      select jsonb_build_object('status', 'active', 'space_id', a.id, 'activated_at', a.activated_at,
        'version', a.version,
        'partner', (select jsonb_build_object('id', p.id, 'display_name', p.display_name,
                      'time_zone', p.time_zone, 'city_label', p.city_label,
                      'awake_from', p.awake_from, 'awake_to', p.awake_to)
                    from public.space_members o join public.profiles p on p.id = o.user_id
                    where o.space_id = a.id and o.user_id <> (select uid from me) and o.state = 'active'))
      from active a)
    when exists (select 1 from waiting) then (
      select jsonb_build_object('status', 'waiting', 'space_id', w.id, 'space_state', w.state,
        'invite_expires_at', (select max(i.expires_at) from public.pairing_invites i
                               where i.space_id = w.id and i.state in ('issued', 'claimed')))
      from waiting w)
    else jsonb_build_object('status', 'none') end
$$;

-- ---------------------------------------------------------------------------
-- Aparelhos que recebem avisos (Web Push agora; Expo Push quando houver build)
-- ---------------------------------------------------------------------------
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id),
  endpoint text not null unique check (endpoint ~ '^https://' and char_length(endpoint) <= 1000),
  p256dh text not null check (char_length(p256dh) <= 200),
  auth_key text not null check (char_length(auth_key) <= 100),
  user_agent text check (user_agent is null or char_length(user_agent) <= 300),
  created_at timestamptz not null default now(),
  last_success_at timestamptz,
  failures integer not null default 0
);
create index push_subscriptions_user on public.push_subscriptions(user_id);

create or replace function public.save_push_subscription(
  p_endpoint text, p_p256dh text, p_auth text, p_user_agent text default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := public.dc_require_user();
begin
  if not exists (select 1 from public.profiles where id = v_uid and deleted_at is null) then
    raise exception using errcode = 'P0001', message = 'dc:profile_required';
  end if;
  if p_endpoint is null or p_endpoint !~ '^https://' or char_length(p_endpoint) > 1000
     or coalesce(p_p256dh, '') = '' or coalesce(p_auth, '') = '' then
    raise exception using errcode = 'P0001', message = 'dc:invalid_subscription';
  end if;
  -- O mesmo navegador pode mudar de conta: a inscrição passa a ser só da conta atual.
  insert into public.push_subscriptions(user_id, endpoint, p256dh, auth_key, user_agent)
  values (v_uid, p_endpoint, p_p256dh, p_auth, left(p_user_agent, 300))
  on conflict (endpoint) do update set user_id = v_uid, p256dh = excluded.p256dh, auth_key = excluded.auth_key,
    user_agent = excluded.user_agent, failures = 0;
  return jsonb_build_object('status', 'ok');
end $$;

create or replace function public.remove_push_subscription(p_endpoint text) returns jsonb
language sql security definer set search_path = public, pg_temp as $$
  with d as (delete from public.push_subscriptions where endpoint = p_endpoint and user_id = public.dc_require_user() returning 1)
  select jsonb_build_object('status', 'ok', 'removed', (select count(*) from d))
$$;

create or replace function public.notification_status() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'devices', (select count(*) from public.push_subscriptions where user_id = auth.uid()),
    'moments', p.notify_moments, 'plans', p.notify_plans, 'reminders', p.notify_reminders,
    'quiet_from', p.quiet_from, 'quiet_to', p.quiet_to)
  from public.profiles p where p.id = auth.uid()
$$;

-- ---------------------------------------------------------------------------
-- Avisos agendados (NotificationIntent). Um aviso por destinatário, objeto, revisão e
-- categoria; revalidado no envio. Nunca carrega texto, foto ou link do conteúdo.
-- ---------------------------------------------------------------------------
create table public.notification_intents (
  id bigserial primary key,
  dedupe_key text not null unique,
  recipient_id uuid not null references public.profiles(id),
  space_id uuid not null references public.couple_spaces(id),
  category text not null check (category in ('moment', 'plan_proposed', 'plan_confirmed', 'plan_cancelled', 'plan_reminder')),
  object_id uuid not null,
  revision_id uuid,
  due_at timestamptz not null default now(),
  expires_at timestamptz not null,
  state text not null default 'pending'
    check (state in ('pending', 'sending', 'sent', 'cancelled', 'expired', 'skipped', 'failed')),
  attempts integer not null default 0,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
create index notification_intents_due on public.notification_intents(due_at) where state = 'pending';
create index notification_intents_object on public.notification_intents(object_id) where state = 'pending';

create or replace function public.dc_enqueue_notification(
  p_recipient uuid, p_space uuid, p_category text, p_object uuid, p_revision uuid,
  p_due timestamptz, p_expires timestamptz
) returns void
language sql security definer set search_path = public, pg_temp as $$
  insert into public.notification_intents(dedupe_key, recipient_id, space_id, category, object_id, revision_id, due_at, expires_at)
  select concat_ws(':', p_recipient, p_category, p_object, coalesce(p_revision::text, '-')),
         p_recipient, p_space, p_category, p_object, p_revision, greatest(p_due, now()), p_expires
  where p_recipient is not null and p_expires > now()
  on conflict (dedupe_key) do nothing
$$;

create or replace function public.dc_other_member(p_space uuid, p_user uuid) returns uuid
language sql stable security definer set search_path = public, pg_temp as $$
  select user_id from public.space_members where space_id = p_space and user_id <> p_user and state = 'active' limit 1
$$;

-- Momento publicado -> aviso ao par.
create or replace function public.dc_notify_moment() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.state = 'published' then
    perform public.dc_enqueue_notification(public.dc_other_member(new.space_id, new.author_id), new.space_id,
      'moment', new.id, null, now(), now() + interval '24 hours');
  elsif tg_op = 'UPDATE' and new.state = 'deleted' and old.state <> 'deleted' then
    update public.notification_intents set state = 'cancelled', finished_at = now()
     where object_id = new.id and state = 'pending';
  end if;
  return null;
end $$;
create trigger moments_notify after insert or update of state on public.moments
  for each row execute function public.dc_notify_moment();

-- Nova proposta ou proposta de alteração -> aviso ao par.
create or replace function public.dc_notify_revision() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_space uuid;
begin
  select space_id into v_space from public.plans where id = new.plan_id;
  perform public.dc_enqueue_notification(public.dc_other_member(v_space, new.proposer_id), v_space,
    'plan_proposed', new.plan_id, new.id, now(), now() + interval '7 days');
  return null;
end $$;
create trigger plan_revisions_notify after insert on public.plan_revisions
  for each row execute function public.dc_notify_revision();

-- Plano confirmado/remarcado/cancelado -> avisos e lembretes 30 min antes.
create or replace function public.dc_notify_plan() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r public.plan_revisions;
  m record;
begin
  if new.state = 'cancelled' and old.state <> 'cancelled' then
    update public.notification_intents set state = 'cancelled', finished_at = now()
     where object_id = new.id and state = 'pending';
    perform public.dc_enqueue_notification(public.dc_other_member(new.space_id, new.cancelled_by), new.space_id,
      'plan_cancelled', new.id, null, now(), now() + interval '24 hours');
    return null;
  end if;
  if new.confirmed_revision_id is not null and new.confirmed_revision_id is distinct from old.confirmed_revision_id then
    select * into r from public.plan_revisions where id = new.confirmed_revision_id;
    -- Remarcação aceita substitui os lembretes antigos (RF08).
    update public.notification_intents set state = 'cancelled', finished_at = now()
     where object_id = new.id and category = 'plan_reminder' and state = 'pending'
       and revision_id is distinct from r.id;
    perform public.dc_enqueue_notification(r.proposer_id, new.space_id, 'plan_confirmed', new.id, r.id,
      now(), now() + interval '24 hours');
    if r.starts_at is not null and r.starts_at > now() then
      for m in select user_id from public.space_members where space_id = new.space_id and state = 'active' loop
        perform public.dc_enqueue_notification(m.user_id, new.space_id, 'plan_reminder', new.id, r.id,
          r.starts_at - interval '30 minutes', r.starts_at);
      end loop;
    end if;
  end if;
  return null;
end $$;
create trigger plans_notify after update on public.plans
  for each row execute function public.dc_notify_plan();

-- Fim do vínculo invalida os avisos pendentes daquele espaço (RF09).
create or replace function public.dc_cancel_space_notifications() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.state = 'ended' and old.state <> 'ended' then
    update public.notification_intents set state = 'cancelled', finished_at = now()
     where space_id = new.id and state = 'pending';
  end if;
  return null;
end $$;
create trigger couple_spaces_cancel_notifications after update of state on public.couple_spaces
  for each row execute function public.dc_cancel_space_notifications();

-- Minuto do dia no fuso da pessoa e se ele cai no silêncio (que pode cruzar a meia-noite).
create or replace function public.dc_in_window(p_minute integer, p_from integer, p_to integer) returns boolean
language sql immutable as $$
  select case when p_from <= p_to then p_minute >= p_from and p_minute < p_to
              else p_minute >= p_from or p_minute < p_to end
$$;

-- Serviço (API): pega avisos vencidos, revalida e devolve os que podem sair agora.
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
    v_pref := case i.category when 'moment' then p.notify_moments when 'plan_reminder' then p.notify_reminders
                               else p.notify_plans end;
    if not v_pref then
      update public.notification_intents set state = 'skipped', finished_at = now() where id = i.id; continue;
    end if;
    -- O objeto ainda está no estado que motivou o aviso?
    v_ok := true;
    rv := null;
    if i.category = 'moment' then
      v_ok := exists (select 1 from public.moments where id = i.object_id and state = 'published');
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

create or replace function public.dc_finish_notification(p_id bigint, p_state text) returns void
language sql security definer set search_path = public, pg_temp as $$
  update public.notification_intents
     set state = case when p_state in ('sent', 'skipped', 'failed') then p_state else 'failed' end, finished_at = now()
   where id = p_id and state = 'sending'
$$;

-- Avisos presos em "sending" (API caiu no meio) voltam para a fila uma vez.
create or replace function public.dc_requeue_stuck_notifications() returns integer
language sql security definer set search_path = public, pg_temp as $$
  with u as (
    update public.notification_intents
       set state = case when attempts >= 3 then 'failed' else 'pending' end,
           finished_at = case when attempts >= 3 then now() end
     where state = 'sending' and due_at < now() - interval '5 minutes'
    returning 1)
  select count(*)::int from u
$$;

-- ---------------------------------------------------------------------------
-- Exportação (RF09): assíncrona, só conteúdo de autoria de quem pede, 24 h para baixar.
-- ---------------------------------------------------------------------------
create table public.export_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id),
  state text not null default 'requested'
    check (state in ('requested', 'processing', 'ready', 'failed', 'expired', 'cancelled')),
  object_path text,
  bytes bigint,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  ready_at timestamptz,
  expires_at timestamptz,
  purged_at timestamptz
);
create index export_jobs_user on public.export_jobs(user_id, created_at desc);
create index export_jobs_todo on public.export_jobs(created_at) where state = 'requested';

create or replace function public.dc_export_json(j public.export_jobs) returns jsonb
language sql stable as $$
  select jsonb_build_object('id', j.id,
    'state', case when j.state = 'ready' and j.expires_at <= now() then 'expired' else j.state end,
    'created_at', j.created_at, 'ready_at', j.ready_at, 'expires_at', j.expires_at, 'bytes', j.bytes)
$$;

create or replace function public.request_export() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  j public.export_jobs;
begin
  if not exists (select 1 from public.profiles where id = v_uid and deleted_at is null) then
    raise exception using errcode = 'P0001', message = 'dc:profile_required';
  end if;
  perform 1 from public.profiles where id = v_uid for update;
  select * into j from public.export_jobs
   where user_id = v_uid and state in ('requested', 'processing') order by created_at desc limit 1;
  if j.id is not null then return jsonb_build_object('status', 'in_progress', 'job', public.dc_export_json(j)); end if;
  if (select count(*) from public.export_jobs where user_id = v_uid and created_at > now() - interval '24 hours') >= 5 then
    return jsonb_build_object('status', 'too_many');
  end if;
  insert into public.export_jobs(user_id) values (v_uid) returning * into j;
  return jsonb_build_object('status', 'ok', 'job', public.dc_export_json(j));
end $$;

create or replace function public.my_exports() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(public.dc_export_json(j) order by j.created_at desc), '[]'::jsonb)
  from (select * from public.export_jobs where user_id = auth.uid() order by created_at desc limit 5) j
$$;

-- Caminho do arquivo pronto, revalidando dono, estado e prazo no download.
create or replace function public.export_download_path(p_job uuid) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select object_path from public.export_jobs
   where id = p_job and user_id = auth.uid() and state = 'ready' and expires_at > now()
     and exists (select 1 from public.profiles where id = auth.uid() and deleted_at is null)
$$;

-- Serviço: próximo trabalho a montar.
create or replace function public.dc_claim_export() returns public.export_jobs
language plpgsql security definer set search_path = public, pg_temp as $$
declare j public.export_jobs;
begin
  update public.export_jobs set state = 'requested', started_at = null
   where state = 'processing' and started_at < now() - interval '15 minutes';
  select * into j from public.export_jobs where state = 'requested' order by created_at limit 1 for update skip locked;
  if j.id is null then return null; end if;
  update public.export_jobs set state = 'processing', started_at = now() where id = j.id returning * into j;
  return j;
end $$;

-- Serviço: dados de autoria da pessoa (perfil, preferências, momentos e propostas).
create or replace function public.dc_export_data(p_user uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'generated_at', now(),
    'profile', (select jsonb_build_object('display_name', display_name, 'locale', locale, 'time_zone', time_zone,
                  'hour_cycle', hour_cycle, 'city_label', city_label, 'created_at', created_at,
                  'notifications', jsonb_build_object('moments', notify_moments, 'plans', notify_plans,
                                                      'reminders', notify_reminders),
                  'awake_from', awake_from, 'awake_to', awake_to)
                from public.profiles where id = p_user),
    'moments', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'published_at', m.published_at,
                  'body', m.body, 'photo', a.object_path, 'photo_mime', a.mime) order by m.published_at)
                from public.moments m left join public.media_assets a on a.id = m.media_id and a.state = 'attached'
                where m.author_id = p_user and m.state = 'published'), '[]'::jsonb),
    'plan_proposals', coalesce((select jsonb_agg(jsonb_build_object('plan_id', r.plan_id, 'revision', r.rev_no,
                  'kind', r.kind, 'activity', r.activity, 'starts_at', r.starts_at, 'zone', r.origin_zone,
                  'duration_minutes', r.duration_minutes, 'local_date', r.local_date, 'ref_zone', r.ref_zone,
                  'link', r.link, 'note', r.note, 'proposed_at', r.created_at) order by r.created_at)
                from public.plan_revisions r where r.proposer_id = p_user), '[]'::jsonb))
$$;

create or replace function public.dc_finish_export(p_job uuid, p_ok boolean, p_path text, p_bytes bigint) returns void
language sql security definer set search_path = public, pg_temp as $$
  update public.export_jobs
     set state = case when not p_ok then 'failed'
                      when exists (select 1 from public.profiles where id = user_id and deleted_at is not null) then 'cancelled'
                      else 'ready' end,
         object_path = p_path, bytes = p_bytes,
         ready_at = case when p_ok then now() end,
         expires_at = case when p_ok then now() + interval '24 hours' end
   where id = p_job and state = 'processing'
$$;

-- ---------------------------------------------------------------------------
-- Exclusão de conta (RF09): revoga o vínculo e torna o conteúdo indisponível na hora.
-- As sessões são apagadas pela API em seguida; os objetos do bucket, pela purga.
-- ---------------------------------------------------------------------------
alter table public.media_assets add column purged_at timestamptz;

create or replace function public.delete_my_account(p_confirm text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  v_space uuid;
begin
  if p_confirm is distinct from 'DELETE' then
    raise exception using errcode = 'P0001', message = 'dc:confirmation_required';
  end if;
  perform 1 from public.profiles where id = v_uid for update;
  if not found then return jsonb_build_object('status', 'deleted'); end if;
  -- Vínculo ativo ou espaço em espera: encerra com o motivo certo.
  for v_space in select space_id from public.space_members where user_id = v_uid and state in ('active', 'pending') loop
    perform public.end_space(v_space);
    update public.couple_spaces set ended_reason = 'account_deleted' where id = v_space;
  end loop;
  update public.pairing_invites set state = 'revoked' where issuer_id = v_uid and state in ('issued', 'claimed');
  update public.moments set state = 'deleted', body = null, deleted_at = now(), change_seq = nextval('public.dc_change_seq')
   where author_id = v_uid and state = 'published';
  update public.media_assets set state = 'deleted' where owner_id = v_uid and state <> 'deleted';
  update public.reactions set active = false where user_id = v_uid and active;
  update public.notification_intents set state = 'cancelled', finished_at = now()
   where recipient_id = v_uid and state = 'pending';
  update public.export_jobs set state = 'cancelled' where user_id = v_uid and state in ('requested', 'processing', 'ready');
  delete from public.push_subscriptions where user_id = v_uid;
  update public.profiles
     set deleted_at = now(), display_name = '-', city_label = null,
         notify_moments = false, notify_plans = false, notify_reminders = false, updated_at = now()
   where id = v_uid;
  return jsonb_build_object('status', 'deleted');
end $$;

-- Perfil excluído não aparece mais para o app.
create or replace function public.dc_profile_alive(p_user uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.profiles where id = p_user and deleted_at is null)
$$;

-- Serviço: objetos do bucket a apagar (mídia excluída e exportações vencidas).
create or replace function public.dc_purge_candidates(p_limit integer default 100)
returns table(kind text, id uuid, object_path text)
language sql stable security definer set search_path = public, pg_temp as $$
  (select 'media', a.id, a.object_path from public.media_assets a
    where a.state = 'deleted' and a.purged_at is null limit p_limit)
  union all
  (select 'export', j.id, j.object_path from public.export_jobs j
    where j.object_path is not null and j.purged_at is null
      and (j.state in ('cancelled', 'failed') or j.expires_at <= now()) limit p_limit)
$$;

create or replace function public.dc_mark_purged(p_kind text, p_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_kind = 'media' then
    update public.media_assets set purged_at = now() where id = p_id;
  else
    update public.export_jobs set purged_at = now(),
      state = case when state = 'ready' then 'expired' else state end where id = p_id;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Permissões
-- ---------------------------------------------------------------------------
alter table public.push_subscriptions enable row level security;
alter table public.notification_intents enable row level security;
alter table public.export_jobs enable row level security;

revoke execute on function
  public.dc_enqueue_notification(uuid, uuid, text, uuid, uuid, timestamptz, timestamptz),
  public.dc_other_member(uuid, uuid),
  public.dc_notify_moment(), public.dc_notify_revision(), public.dc_notify_plan(),
  public.dc_cancel_space_notifications(),
  public.dc_in_window(integer, integer, integer),
  public.dc_claim_notifications(integer), public.dc_finish_notification(bigint, text),
  public.dc_requeue_stuck_notifications(),
  public.dc_export_json(public.export_jobs), public.dc_claim_export(), public.dc_export_data(uuid),
  public.dc_finish_export(uuid, boolean, text, bigint),
  public.dc_profile_alive(uuid), public.dc_purge_candidates(integer), public.dc_mark_purged(text, uuid),
  public.save_day_window(integer, integer), public.save_push_subscription(text, text, text, text),
  public.remove_push_subscription(text), public.notification_status(),
  public.request_export(), public.my_exports(), public.export_download_path(uuid),
  public.delete_my_account(text)
from public;

grant execute on function
  public.save_day_window(integer, integer), public.save_push_subscription(text, text, text, text),
  public.remove_push_subscription(text), public.notification_status(),
  public.request_export(), public.my_exports(), public.export_download_path(uuid),
  public.delete_my_account(text), public.dc_export_json(public.export_jobs), public.my_space()
to authenticated;
