-- Bilhete desenhado: um rabisco curto (traços + até 80 letras) que aparece no Hoje do par.
-- O aviso é sempre genérico; o desenho só aparece dentro do app. Fica 48 h em destaque
-- e some do banco depois de 30 dias.
create table public.doodles (
  id uuid primary key,
  space_id uuid not null references public.couple_spaces(id),
  from_id uuid not null references public.profiles(id),
  strokes jsonb not null,
  caption text check (caption is null or char_length(caption) between 1 and 80),
  created_at timestamptz not null default now()
);
create index doodles_space on public.doodles(space_id, created_at desc);
alter table public.doodles enable row level security;
revoke all on public.doodles from public, authenticated;

alter table public.notification_intents drop constraint notification_intents_category_check;
alter table public.notification_intents add constraint notification_intents_category_check
  check (category in ('moment', 'plan_proposed', 'plan_confirmed', 'plan_cancelled', 'plan_reminder', 'status',
                      'question', 'action', 'gift', 'letter', 'nudge', 'doodle'));

-- Traços: [{"c":0-4,"w":1-3,"p":[x,y,x,y,...]}], coordenadas inteiras de 0 a 1000.
create or replace function public.dc_valid_strokes(p jsonb) returns boolean
language plpgsql immutable set search_path = public, pg_temp as $$
declare
  s jsonb;
  v jsonb;
  v_total integer := 0;
  v_n integer;
begin
  if p is null or jsonb_typeof(p) <> 'array' then return false; end if;
  if jsonb_array_length(p) < 1 or jsonb_array_length(p) > 120 then return false; end if;
  if octet_length(p::text) > 64000 then return false; end if;
  for s in select * from jsonb_array_elements(p) loop
    if jsonb_typeof(s) <> 'object' or jsonb_typeof(s->'p') <> 'array'
       or jsonb_typeof(s->'c') <> 'number' or jsonb_typeof(s->'w') <> 'number' then return false; end if;
    if (s->>'c')::numeric not in (0, 1, 2, 3, 4) or (s->>'w')::numeric not in (1, 2, 3) then return false; end if;
    if (select count(*) from jsonb_object_keys(s)) <> 3 then return false; end if;
    v_n := jsonb_array_length(s->'p');
    if v_n < 2 or v_n % 2 <> 0 then return false; end if;
    v_total := v_total + v_n / 2;
    if v_total > 4000 then return false; end if;
    for v in select * from jsonb_array_elements(s->'p') loop
      if jsonb_typeof(v) <> 'number' or (v::text)::numeric <> trunc((v::text)::numeric)
         or (v::text)::numeric < 0 or (v::text)::numeric > 1000 then return false; end if;
    end loop;
  end loop;
  return true;
end $$;
revoke execute on function public.dc_valid_strokes(jsonb) from public, authenticated;

create or replace function public.dc_doodle_json(d public.doodles, p_uid uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select case when d.id is null then null else jsonb_build_object(
    'id', d.id, 'mine', d.from_id = p_uid, 'strokes', d.strokes, 'caption', d.caption, 'created_at', d.created_at) end
$$;
revoke execute on function public.dc_doodle_json(public.doodles, uuid) from public, authenticated;

-- Envia um bilhete. Um a cada 2 minutos e até 20 por dia; o mesmo id repetido não duplica.
create or replace function public.send_doodle(p_id uuid, p_strokes jsonb, p_caption text default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  v_space uuid := public.dc_active_space_of(v_uid);
  v_caption text := nullif(btrim(coalesce(p_caption, '')), '');
begin
  if v_space is null then return jsonb_build_object('status', 'bond_not_active'); end if;
  if exists (select 1 from public.doodles where id = p_id) then
    if exists (select 1 from public.doodles where id = p_id and from_id = v_uid) then return jsonb_build_object('status', 'ok'); end if;
    perform public.dc_raise('id_conflict');
  end if;
  if not public.dc_valid_strokes(p_strokes) then perform public.dc_raise('invalid_doodle'); end if;
  if v_caption is not null and char_length(v_caption) > 80 then perform public.dc_raise('text_too_long'); end if;
  if exists (select 1 from public.doodles where space_id = v_space and from_id = v_uid and created_at > now() - interval '2 minutes') then
    return jsonb_build_object('status', 'too_soon');
  end if;
  if (select count(*) from public.doodles where space_id = v_space and from_id = v_uid and created_at > now() - interval '1 day') >= 20 then
    return jsonb_build_object('status', 'rate_limited');
  end if;
  delete from public.doodles where space_id = v_space and created_at < now() - interval '30 days';
  insert into public.doodles(id, space_id, from_id, strokes, caption) values (p_id, v_space, v_uid, p_strokes, v_caption);
  perform public.dc_enqueue_notification(public.dc_other_member(v_space, v_uid), v_space, 'doodle', p_id, null, now(), now() + interval '12 hours');
  return jsonb_build_object('status', 'ok');
end $$;

-- O último bilhete de cada lado nas últimas 48 h.
create or replace function public.doodle_summary() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  v_space uuid := public.dc_active_space_of(v_uid);
  v_p public.doodles;
  v_m public.doodles;
begin
  if v_space is null then return jsonb_build_object('partner', null, 'mine', null); end if;
  select * into v_p from public.doodles where space_id = v_space and from_id <> v_uid and created_at > now() - interval '48 hours' order by created_at desc limit 1;
  select * into v_m from public.doodles where space_id = v_space and from_id = v_uid and created_at > now() - interval '48 hours' order by created_at desc limit 1;
  return jsonb_build_object('partner', public.dc_doodle_json(v_p, v_uid), 'mine', public.dc_doodle_json(v_m, v_uid));
end $$;

revoke execute on function public.send_doodle(uuid, jsonb, text), public.doodle_summary() from public;
grant execute on function public.send_doodle(uuid, jsonb, text), public.doodle_summary() to authenticated;

-- Conta excluída: os bilhetes dela saem junto.
create or replace function public.dc_doodles_profile_deleted() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.deleted_at is not null and old.deleted_at is null then
    delete from public.doodles where from_id = new.id;
  end if;
  return new;
end $$;
revoke execute on function public.dc_doodles_profile_deleted() from public, authenticated;
create trigger dc_doodles_profile_deleted after update of deleted_at on public.profiles
  for each row execute function public.dc_doodles_profile_deleted();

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
    v_pref := case when i.category in ('moment', 'status', 'question', 'gift', 'letter', 'nudge', 'doodle') then p.notify_moments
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
    elsif i.category = 'doodle' then
      v_ok := exists (select 1 from public.doodles where id = i.object_id);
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
