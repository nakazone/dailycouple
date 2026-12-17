-- "Pensando em você": um toque de carinho que chega ao par como aviso e aparece na Home.
-- Sem texto livre (o aviso é sempre genérico) e com limite para não virar spam.
create table public.nudges (
  id uuid primary key,
  space_id uuid not null references public.couple_spaces(id),
  from_id uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);
create index nudges_space on public.nudges(space_id, created_at desc);
alter table public.nudges enable row level security;
revoke all on public.nudges from public, authenticated;

alter table public.notification_intents drop constraint notification_intents_category_check;
alter table public.notification_intents add constraint notification_intents_category_check
  check (category in ('moment', 'plan_proposed', 'plan_confirmed', 'plan_cancelled', 'plan_reminder', 'status',
                      'question', 'action', 'gift', 'letter', 'nudge'));

-- Envia um toque. Um por minuto e até 30 por dia; o mesmo id repetido não duplica.
create or replace function public.send_nudge(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  v_space uuid := public.dc_active_space_of(v_uid);
begin
  if v_space is null then return jsonb_build_object('status', 'bond_not_active'); end if;
  if exists (select 1 from public.nudges where id = p_id) then
    if exists (select 1 from public.nudges where id = p_id and from_id = v_uid) then return jsonb_build_object('status', 'ok'); end if;
    perform public.dc_raise('id_conflict');
  end if;
  if exists (select 1 from public.nudges where space_id = v_space and from_id = v_uid and created_at > now() - interval '1 minute') then
    return jsonb_build_object('status', 'nudge_too_soon');
  end if;
  if (select count(*) from public.nudges where space_id = v_space and from_id = v_uid and created_at > now() - interval '1 day') >= 30 then
    return jsonb_build_object('status', 'rate_limited');
  end if;
  insert into public.nudges(id, space_id, from_id) values (p_id, v_space, v_uid);
  perform public.dc_enqueue_notification(public.dc_other_member(v_space, v_uid), v_space, 'nudge', p_id, null, now(), now() + interval '1 hour');
  return jsonb_build_object('status', 'ok');
end $$;

-- O toque mais recente de cada lado nas últimas 24 h, e quantos o par mandou nesse tempo.
create or replace function public.nudge_summary() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  with s as (select public.dc_active_space_of(auth.uid()) as id)
  select jsonb_build_object(
    'partner_last', (select max(n.created_at) from public.nudges n, s where n.space_id = s.id and n.from_id <> auth.uid() and n.created_at > now() - interval '1 day'),
    'partner_today', (select count(*) from public.nudges n, s where n.space_id = s.id and n.from_id <> auth.uid() and n.created_at > now() - interval '1 day'),
    'mine_last', (select max(n.created_at) from public.nudges n, s where n.space_id = s.id and n.from_id = auth.uid() and n.created_at > now() - interval '1 day'))
$$;

revoke execute on function public.send_nudge(uuid), public.nudge_summary() from public;
grant execute on function public.send_nudge(uuid), public.nudge_summary() to authenticated;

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
    v_pref := case when i.category in ('moment', 'status', 'question', 'gift', 'letter', 'nudge') then p.notify_moments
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
    elsif i.category = 'action' then
      -- Tarefa, ritual ou desafio ainda proposto ou ativo.
      v_ok := exists (select 1 from public.actions where id = i.object_id and state in ('proposed', 'active'))
           or exists (select 1 from public.challenges where id = i.object_id and state in ('proposed', 'active'));
    elsif i.category = 'gift' then
      v_ok := exists (select 1 from public.gift_reveals where id = i.object_id);
    elsif i.category = 'nudge' then
      v_ok := exists (select 1 from public.nudges where id = i.object_id);
    elsif i.category = 'letter' then
      v_ok := exists (select 1 from public.letters where id = i.object_id and state = 'delivered');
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
      if i.category in ('plan_reminder', 'nudge') then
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

revoke execute on function public.dc_claim_notifications(integer) from public;
