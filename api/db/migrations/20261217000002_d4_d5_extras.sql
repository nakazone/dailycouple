-- D4, D5 e conteúdo auxiliar (especificação V2, seções 12 a 14): músicas, séries e filmes,
-- localização própria (check-in e sessão temporária), contexto, cuidados, cartas, preparo
-- da visita e fase do casal. Integrações externas não são simuladas: aqui só há conteúdo
-- próprio (links e progresso manual).

-- ===========================================================================
-- Música: link + dedicatória. Não guarda áudio nem promete tocar dentro do app.
-- ===========================================================================
alter table public.couple_spaces add column phase text not null default 'apart'
  check (phase in ('apart', 'visiting', 'together'));

create table public.music_shares (
  id uuid primary key,
  space_id uuid not null references public.couple_spaces(id),
  author_id uuid not null references public.profiles(id),
  url text not null check (public.dc_https_ok(url)),
  provider text not null,
  title text check (title is null or char_length(title) <= 100),
  dedication text check (dedication is null or char_length(dedication) <= 500),
  plan_id uuid references public.plans(id),
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index music_shares_space on public.music_shares(space_id, created_at desc);

create or replace function public.dc_music_provider(p_url text) returns text
language sql immutable as $$
  select case
    when p_url ~* '^https://([a-z0-9-]+\.)*spotify\.com/' or p_url ~* '^https://spotify\.link/' then 'spotify'
    when p_url ~* '^https://music\.apple\.com/' then 'apple_music'
    when p_url ~* '^https://(music\.)?youtube\.com/|^https://youtu\.be/' then 'youtube'
    when p_url ~* '^https://([a-z0-9-]+\.)*deezer\.com/|^https://deezer\.page\.link/' then 'deezer'
    when p_url ~* '^https://([a-z0-9-]+\.)*soundcloud\.com/' then 'soundcloud'
    else 'other' end
$$;

create or replace function public.share_music(p_id uuid, p_url text, p_title text, p_dedication text, p_plan_id uuid default null)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  v_space uuid := public.dc_active_space_of(v_uid);
  v_url text := btrim(coalesce(p_url, ''));
  v_ded text := nullif(public.dc_clean_text(coalesce(p_dedication, '')), '');
  v_title text := nullif(public.dc_clean_text(coalesce(p_title, '')), '');
begin
  if v_space is null then return jsonb_build_object('status', 'bond_not_active'); end if;
  if v_url = '' or not public.dc_https_ok(v_url) then perform public.dc_raise('invalid_url'); end if;
  if v_ded is not null and char_length(v_ded) > 500 then perform public.dc_raise('text_too_long'); end if;
  if v_title is not null and char_length(v_title) > 100 then perform public.dc_raise('invalid_title'); end if;
  if p_plan_id is not null and not exists (select 1 from public.plans where id = p_plan_id and space_id = v_space) then
    perform public.dc_raise('not_found');
  end if;
  insert into public.music_shares(id, space_id, author_id, url, provider, title, dedication, plan_id)
  values (p_id, v_space, v_uid, v_url, public.dc_music_provider(v_url), v_title, v_ded, p_plan_id)
  on conflict (id) do nothing;
  if not found and not exists (select 1 from public.music_shares where id = p_id and author_id = v_uid) then
    perform public.dc_raise('id_conflict');
  end if;
  return jsonb_build_object('status', 'ok');
end $$;

create or replace function public.delete_music_share(p_id uuid) returns jsonb
language sql security definer set search_path = public, pg_temp as $$
  update public.music_shares set deleted_at = now(), url = 'https://deleted.invalid/', title = null, dedication = null
   where id = p_id and author_id = auth.uid() and deleted_at is null;
  select jsonb_build_object('status', 'deleted');
$$;

create or replace function public.list_music() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'mine', m.author_id = auth.uid(), 'url', m.url,
           'provider', m.provider, 'title', m.title, 'dedication', m.dedication, 'plan_id', m.plan_id,
           'created_at', m.created_at) order by m.created_at desc, m.id), '[]'::jsonb)
  from public.music_shares m
  where m.space_id = public.dc_active_space_of(auth.uid()) and m.deleted_at is null
$$;

-- ===========================================================================
-- Séries e filmes: lista do casal, progresso individual, sessão conjunta confirmada por ambos.
-- ===========================================================================
create table public.watch_entries (
  id uuid primary key,
  space_id uuid not null references public.couple_spaces(id),
  created_by uuid not null references public.profiles(id),
  provider text not null default 'manual' check (provider in ('manual', 'tmdb')),
  external_id text,
  media_type text not null check (media_type in ('movie', 'series')),
  title text not null check (char_length(title) between 1 and 100),
  url text check (public.dc_https_ok(url)),
  state text not null default 'want' check (state in ('want', 'watching', 'done', 'dropped')),
  version integer not null default 1,
  created_at timestamptz not null default now(),
  unique (space_id, provider, media_type, external_id)
);

create table public.user_watch_progress (
  user_id uuid not null references public.profiles(id),
  entry_id uuid not null references public.watch_entries(id),
  unit_key text not null,                     -- 'movie' ou 'S01E03'
  season integer,
  episode integer,
  seen boolean not null,
  source text not null default 'manual' check (source in ('manual', 'session')),
  version integer not null default 1,
  updated_at timestamptz not null default now(),
  primary key (user_id, entry_id, unit_key)
);

create table public.watch_sharing (
  user_id uuid not null references public.profiles(id),
  entry_id uuid not null references public.watch_entries(id),
  share_progress boolean not null default false,
  hide_spoilers boolean not null default true,
  primary key (user_id, entry_id)
);

create table public.watch_sessions (
  id uuid primary key,
  entry_id uuid not null references public.watch_entries(id),
  space_id uuid not null references public.couple_spaces(id),
  created_by uuid not null references public.profiles(id),
  unit_key text not null,
  season integer,
  episode integer,
  plan_id uuid references public.plans(id),
  state text not null default 'proposed' check (state in ('proposed', 'confirmed', 'cancelled')),
  created_at timestamptz not null default now()
);

create table public.watch_session_confirmations (
  session_id uuid not null references public.watch_sessions(id),
  user_id uuid not null references public.profiles(id),
  confirmed_at timestamptz not null default now(),
  primary key (session_id, user_id)
);

create or replace function public.dc_unit_key(p_season integer, p_episode integer) returns text
language sql immutable as $$
  select case when p_season is null then 'movie' else format('S%sE%s', lpad(p_season::text, 2, '0'), lpad(p_episode::text, 2, '0')) end
$$;

-- Último episódio visto, em ordem (temporada, episódio).
create or replace function public.dc_last_seen(p_user uuid, p_entry uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select (select jsonb_build_object('season', season, 'episode', episode, 'unit', unit_key)
            from public.user_watch_progress where user_id = p_user and entry_id = p_entry and seen and season is not null
           order by season desc, episode desc limit 1)
$$;

create or replace function public.dc_watch_json(e public.watch_entries, p_uid uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_partner uuid := public.dc_other_member(e.space_id, p_uid);
  my_share public.watch_sharing;
  pa_share public.watch_sharing;
  mine jsonb := public.dc_last_seen(p_uid, e.id);
  theirs jsonb;
  v_ahead boolean := false;
  v_next jsonb;
begin
  select * into my_share from public.watch_sharing where user_id = p_uid and entry_id = e.id;
  select * into pa_share from public.watch_sharing where user_id = v_partner and entry_id = e.id;
  -- Progresso do par só com o compartilhamento explícito dele para este título.
  if coalesce(pa_share.share_progress, false) then
    theirs := public.dc_last_seen(v_partner, e.id);
    -- Anti-spoiler aplicado aqui na API: se o par está à frente, não revela onde.
    if coalesce(my_share.hide_spoilers, true) and theirs is not null and (mine is null
       or ((theirs->>'season')::int, (theirs->>'episode')::int) > ((mine->>'season')::int, (mine->>'episode')::int)) then
      v_ahead := true; theirs := null;
    end if;
  end if;
  -- Próximo episódio comum só quando os dois compartilham.
  if e.media_type = 'series' and coalesce(my_share.share_progress, false) and coalesce(pa_share.share_progress, false) then
    with a as (select public.dc_last_seen(p_uid, e.id) l union all select public.dc_last_seen(v_partner, e.id))
    select case when count(*) filter (where l is null) > 0 then jsonb_build_object('season', 1, 'episode', 1)
                else (select jsonb_build_object('season', (l->>'season')::int, 'episode', (l->>'episode')::int + 1) from a
                       order by (l->>'season')::int, (l->>'episode')::int limit 1) end
      into v_next from a;
  end if;
  return jsonb_build_object('id', e.id, 'mine', e.created_by = p_uid, 'media_type', e.media_type, 'title', e.title,
    'url', e.url, 'provider', e.provider, 'state', e.state, 'version', e.version,
    'my_last', mine,
    'my_movie_seen', coalesce((select seen from public.user_watch_progress where user_id = p_uid and entry_id = e.id and unit_key = 'movie'), false),
    'my_share', coalesce(my_share.share_progress, false), 'my_hide_spoilers', coalesce(my_share.hide_spoilers, true),
    'partner_shares', coalesce(pa_share.share_progress, false), 'partner_last', theirs, 'partner_ahead', v_ahead,
    'partner_movie_seen', case when coalesce(pa_share.share_progress, false) then
        coalesce((select seen from public.user_watch_progress where user_id = v_partner and entry_id = e.id and unit_key = 'movie'), false) end,
    'next_common', v_next,
    'sessions', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'unit', s.unit_key, 'state', s.state,
                    'plan_id', s.plan_id, 'i_confirmed', exists (select 1 from public.watch_session_confirmations c
                       where c.session_id = s.id and c.user_id = p_uid),
                    'partner_confirmed', exists (select 1 from public.watch_session_confirmations c
                       where c.session_id = s.id and c.user_id <> p_uid)) order by s.created_at desc)
                  from public.watch_sessions s where s.entry_id = e.id and s.state <> 'cancelled'), '[]'::jsonb));
end $$;

create or replace function public.save_watch_entry(p_id uuid, p_base_version integer, p_media_type text, p_title text,
                                                   p_url text, p_state text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  v_space uuid := public.dc_active_space_of(v_uid);
  v_title text := public.dc_clean_text(coalesce(p_title, ''));
  v_url text := nullif(btrim(coalesce(p_url, '')), '');
  e public.watch_entries;
begin
  if v_space is null then return jsonb_build_object('status', 'bond_not_active'); end if;
  if char_length(v_title) not between 1 and 100 then perform public.dc_raise('invalid_title'); end if;
  if not public.dc_https_ok(v_url) then perform public.dc_raise('invalid_url'); end if;
  if p_media_type not in ('movie', 'series') or p_state not in ('want', 'watching', 'done', 'dropped') then
    perform public.dc_raise('invalid_entry');
  end if;
  select * into e from public.watch_entries where id = p_id for update;
  if e.id is null then
    insert into public.watch_entries(id, space_id, created_by, media_type, title, url, state)
    values (p_id, v_space, v_uid, p_media_type, v_title, v_url, p_state) returning * into e;
  elsif e.space_id <> v_space then perform public.dc_raise('not_found');
  elsif p_base_version is not null then
    if p_base_version <> e.version then return jsonb_build_object('status', 'version_conflict', 'entry', public.dc_watch_json(e, v_uid)); end if;
    update public.watch_entries set title = v_title, url = v_url, state = p_state, version = version + 1
     where id = p_id returning * into e;
  end if;
  return jsonb_build_object('status', 'ok', 'entry', public.dc_watch_json(e, v_uid));
end $$;

create or replace function public.set_watch_progress(p_entry_id uuid, p_season integer, p_episode integer, p_seen boolean)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  e public.watch_entries;
begin
  select * into e from public.watch_entries where id = p_entry_id;
  if e.id is null or not public.dc_is_active_member(e.space_id, v_uid) then perform public.dc_raise('not_found'); end if;
  if e.media_type = 'series' and (p_season is null or p_episode is null or p_season not between 0 and 100 or p_episode not between 1 and 500) then
    perform public.dc_raise('invalid_episode');
  end if;
  -- Marcação isolada avança só quem marcou.
  insert into public.user_watch_progress(user_id, entry_id, unit_key, season, episode, seen)
  values (v_uid, e.id, public.dc_unit_key(case when e.media_type = 'series' then p_season end, p_episode),
          case when e.media_type = 'series' then p_season end, case when e.media_type = 'series' then p_episode end, p_seen)
  on conflict (user_id, entry_id, unit_key) do update set seen = excluded.seen, source = 'manual',
    version = public.user_watch_progress.version + 1, updated_at = now();
  return jsonb_build_object('status', 'ok', 'entry', public.dc_watch_json(e, v_uid));
end $$;

create or replace function public.set_watch_sharing(p_entry_id uuid, p_share boolean, p_hide_spoilers boolean) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  e public.watch_entries;
begin
  select * into e from public.watch_entries where id = p_entry_id;
  if e.id is null or not public.dc_is_active_member(e.space_id, v_uid) then perform public.dc_raise('not_found'); end if;
  insert into public.watch_sharing(user_id, entry_id, share_progress, hide_spoilers)
  values (v_uid, e.id, coalesce(p_share, false), coalesce(p_hide_spoilers, true))
  on conflict (user_id, entry_id) do update set share_progress = excluded.share_progress, hide_spoilers = excluded.hide_spoilers;
  return jsonb_build_object('status', 'ok', 'entry', public.dc_watch_json(e, v_uid));
end $$;

create or replace function public.propose_watch_session(p_id uuid, p_entry_id uuid, p_season integer, p_episode integer,
                                                        p_plan_id uuid default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  e public.watch_entries;
begin
  select * into e from public.watch_entries where id = p_entry_id;
  if e.id is null or not public.dc_is_active_member(e.space_id, v_uid) then perform public.dc_raise('not_found'); end if;
  if e.media_type = 'series' and (p_season is null or p_episode is null) then perform public.dc_raise('invalid_episode'); end if;
  insert into public.watch_sessions(id, entry_id, space_id, created_by, unit_key, season, episode, plan_id)
  values (p_id, e.id, e.space_id, v_uid, public.dc_unit_key(case when e.media_type = 'series' then p_season end, p_episode),
          case when e.media_type = 'series' then p_season end, case when e.media_type = 'series' then p_episode end, p_plan_id)
  on conflict (id) do nothing;
  insert into public.watch_session_confirmations(session_id, user_id) values (p_id, v_uid) on conflict do nothing;
  return jsonb_build_object('status', 'ok', 'entry', public.dc_watch_json(e, v_uid));
end $$;

-- "Assistimos juntos": cada um confirma por si. Só com as duas confirmações vira sessão
-- conjunta, e então o episódio conta como visto para os dois (cada um consentiu).
create or replace function public.confirm_watch_session(p_id uuid, p_confirm boolean default true) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  s public.watch_sessions;
  e public.watch_entries;
  v_u uuid;
begin
  select * into s from public.watch_sessions where id = p_id for update;
  if s.id is null or not public.dc_is_active_member(s.space_id, v_uid) then perform public.dc_raise('not_found'); end if;
  select * into e from public.watch_entries where id = s.entry_id;
  if s.state = 'confirmed' then return jsonb_build_object('status', 'ok', 'entry', public.dc_watch_json(e, v_uid)); end if;
  if not p_confirm then
    update public.watch_sessions set state = 'cancelled' where id = p_id;
    return jsonb_build_object('status', 'ok', 'entry', public.dc_watch_json(e, v_uid));
  end if;
  insert into public.watch_session_confirmations(session_id, user_id) values (p_id, v_uid) on conflict do nothing;
  if (select count(*) from public.watch_session_confirmations where session_id = p_id) = 2 then
    update public.watch_sessions set state = 'confirmed' where id = p_id;
    for v_u in select user_id from public.watch_session_confirmations where session_id = p_id loop
      insert into public.user_watch_progress(user_id, entry_id, unit_key, season, episode, seen, source)
      values (v_u, s.entry_id, s.unit_key, s.season, s.episode, true, 'session')
      on conflict (user_id, entry_id, unit_key) do update set seen = true, source = 'session',
        version = public.user_watch_progress.version + 1, updated_at = now();
    end loop;
  end if;
  return jsonb_build_object('status', 'ok', 'entry', public.dc_watch_json(e, v_uid));
end $$;

create or replace function public.list_watch() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(public.dc_watch_json(e, auth.uid()) order by (e.state in ('done', 'dropped')), e.created_at desc), '[]'::jsonb)
  from public.watch_entries e where e.space_id = public.dc_active_space_of(auth.uid())
$$;

-- ===========================================================================
-- Localização (seção 13): cada pessoa liga o próprio envio. L0 check-in; L1 sessão
-- temporária com prazo. Só a última posição, com validade; sem trilha.
-- ===========================================================================
create table public.location_grants (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id),
  viewer_id uuid not null references public.profiles(id),
  space_id uuid not null references public.couple_spaces(id),
  mode text not null check (mode in ('checkin', 'session')),
  state text not null default 'active' check (state in ('active', 'revoked')),
  expires_at timestamptz not null,
  version integer not null default 1,
  created_at timestamptz not null default now()
);
create unique index location_grants_one_active on public.location_grants(owner_id) where state = 'active';

create table public.location_sessions (
  id uuid primary key default gen_random_uuid(),
  grant_id uuid not null references public.location_grants(id),
  owner_id uuid not null references public.profiles(id),
  device_id text not null check (char_length(device_id) between 8 and 100),
  epoch integer not null,
  lease_until timestamptz not null,
  last_seq bigint not null default 0,
  state text not null default 'active' check (state in ('active', 'stopped'))
);

create table public.latest_locations (
  session_id uuid primary key references public.location_sessions(id),
  owner_id uuid not null references public.profiles(id),
  seq bigint not null,
  captured_at timestamptz not null,
  received_at timestamptz not null default now(),
  lat double precision not null check (lat between -90 and 90),
  lon double precision not null check (lon between -180 and 180),
  accuracy_m double precision not null check (accuracy_m > 0),
  expires_at timestamptz not null
);

-- Para de compartilhar: revoga grant, encerra sessão e apaga o último ponto.
create or replace function public.dc_location_stop(p_owner uuid) returns void
language sql security definer set search_path = public, pg_temp as $$
  update public.location_grants set state = 'revoked', version = version + 1 where owner_id = p_owner and state = 'active';
  update public.location_sessions set state = 'stopped' where owner_id = p_owner and state = 'active';
  delete from public.latest_locations where owner_id = p_owner;
$$;

create or replace function public.dc_location_open(p_uid uuid, p_mode text, p_minutes integer, p_device text)
returns public.location_sessions
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_space uuid := public.dc_active_space_of(p_uid);
  v_viewer uuid := public.dc_partner_of(p_uid);
  g public.location_grants;
  s public.location_sessions;
begin
  if v_space is null then perform public.dc_raise('bond_not_active'); end if;
  perform 1 from public.profiles where id = p_uid for update;
  perform public.dc_location_stop(p_uid);
  insert into public.location_grants(owner_id, viewer_id, space_id, mode, expires_at)
  values (p_uid, v_viewer, v_space, p_mode, now() + make_interval(mins => p_minutes)) returning * into g;
  insert into public.location_sessions(grant_id, owner_id, device_id, epoch, lease_until)
  values (g.id, p_uid, p_device, coalesce((select max(epoch) from public.location_sessions where owner_id = p_uid), 0) + 1,
          least(g.expires_at, now() + interval '15 minutes'))
  returning * into s;
  return s;
end $$;

create or replace function public.dc_location_accept(s public.location_sessions, p_seq bigint, p_captured_at timestamptz,
  p_lat double precision, p_lon double precision, p_accuracy double precision, p_valid interval) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  g public.location_grants;
  l public.latest_locations;
begin
  select * into g from public.location_grants where id = s.grant_id;
  if s.state <> 'active' or g.state <> 'active' or g.expires_at <= now() or s.lease_until <= now()
     or not public.dc_is_active_member(g.space_id, g.owner_id) or not public.dc_is_active_member(g.space_id, g.viewer_id) then
    return jsonb_build_object('status', 'location_expired');
  end if;
  if p_captured_at > now() + interval '30 seconds' then return jsonb_build_object('status', 'clock_skew'); end if;
  if p_captured_at < now() - interval '5 minutes' then return jsonb_build_object('status', 'sample_too_old'); end if;
  if p_accuracy is null or p_accuracy <= 0 or p_accuracy > 5000 then return jsonb_build_object('status', 'low_accuracy'); end if;
  select * into l from public.latest_locations where session_id = s.id;
  if l.session_id is not null and p_seq <= l.seq then
    -- Mesmo pacote repetido: ok sem efeito. Sequência velha ou corpo diferente: recusa.
    if p_seq = l.seq and l.lat = p_lat and l.lon = p_lon and l.captured_at = p_captured_at then
      return jsonb_build_object('status', 'ok', 'duplicate', true);
    end if;
    return jsonb_build_object('status', 'stale_sequence');
  end if;
  insert into public.latest_locations(session_id, owner_id, seq, captured_at, lat, lon, accuracy_m, expires_at)
  values (s.id, s.owner_id, p_seq, p_captured_at, p_lat, p_lon, p_accuracy, least(g.expires_at, p_captured_at + p_valid))
  on conflict (session_id) do update set seq = excluded.seq, captured_at = excluded.captured_at, received_at = now(),
    lat = excluded.lat, lon = excluded.lon, accuracy_m = excluded.accuracy_m, expires_at = excluded.expires_at;
  update public.location_sessions set last_seq = p_seq where id = s.id;
  return jsonb_build_object('status', 'ok');
end $$;

-- L0: um ponto pontual, válido pelo tempo escolhido (15 a 60 min).
create or replace function public.location_checkin(p_lat double precision, p_lon double precision, p_accuracy double precision,
                                                   p_captured_at timestamptz, p_minutes integer) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  s public.location_sessions;
begin
  if p_minutes not in (15, 30, 60) then perform public.dc_raise('invalid_duration'); end if;
  if public.dc_active_space_of(v_uid) is null then return jsonb_build_object('status', 'bond_not_active'); end if;
  s := public.dc_location_open(v_uid, 'checkin', p_minutes, 'checkin-' || replace(gen_random_uuid()::text, '-', ''));
  return public.dc_location_accept(s, 1, p_captured_at, p_lat, p_lon, p_accuracy, make_interval(mins => p_minutes))
         || jsonb_build_object('expires_at', (select expires_at from public.location_grants where id = s.grant_id));
end $$;

-- L1: sessão temporária com prazo (15 a 240 min). Cada ponto vale 5 min desde a captura.
create or replace function public.start_location_session(p_minutes integer, p_device_id text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  s public.location_sessions;
begin
  if p_minutes not between 15 and 240 then perform public.dc_raise('invalid_duration'); end if;
  if public.dc_active_space_of(v_uid) is null then return jsonb_build_object('status', 'bond_not_active'); end if;
  s := public.dc_location_open(v_uid, 'session', p_minutes, p_device_id);
  return jsonb_build_object('status', 'ok', 'session_id', s.id, 'epoch', s.epoch, 'lease_until', s.lease_until,
    'expires_at', (select expires_at from public.location_grants where id = s.grant_id));
end $$;

create or replace function public.publish_location_point(p_session_id uuid, p_epoch integer, p_seq bigint,
  p_captured_at timestamptz, p_lat double precision, p_lon double precision, p_accuracy double precision) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  s public.location_sessions;
begin
  select * into s from public.location_sessions where id = p_session_id for update;
  if s.id is null or s.owner_id <> v_uid then perform public.dc_raise('not_found'); end if;
  -- Epoch antiga (outro aparelho ou sessão reiniciada) nunca reativa nada.
  if s.epoch <> p_epoch then return jsonb_build_object('status', 'stale_epoch'); end if;
  return public.dc_location_accept(s, p_seq, p_captured_at, p_lat, p_lon, p_accuracy, interval '5 minutes');
end $$;

create or replace function public.renew_location_session(p_session_id uuid, p_epoch integer) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  s public.location_sessions;
  g public.location_grants;
begin
  select * into s from public.location_sessions where id = p_session_id for update;
  if s.id is null or s.owner_id <> v_uid then perform public.dc_raise('not_found'); end if;
  select * into g from public.location_grants where id = s.grant_id;
  if s.epoch <> p_epoch or s.state <> 'active' or g.state <> 'active' or g.expires_at <= now()
     or not public.dc_is_active_member(g.space_id, v_uid) then
    return jsonb_build_object('status', 'location_expired');
  end if;
  update public.location_sessions set lease_until = least(g.expires_at, now() + interval '15 minutes') where id = s.id
  returning * into s;
  return jsonb_build_object('status', 'ok', 'lease_until', s.lease_until, 'expires_at', g.expires_at);
end $$;

create or replace function public.stop_location_sharing() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public.dc_location_stop(public.dc_require_user());
  return jsonb_build_object('status', 'ok');
end $$;

create or replace function public.my_location_state() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select jsonb_build_object('active', true, 'mode', g.mode, 'expires_at', g.expires_at,
             'session_id', s.id, 'epoch', s.epoch, 'lease_until', s.lease_until,
             'last_captured_at', (select captured_at from public.latest_locations where session_id = s.id))
           from public.location_grants g join public.location_sessions s on s.grant_id = g.id and s.state = 'active'
          where g.owner_id = auth.uid() and g.state = 'active' and g.expires_at > now()
            and public.dc_is_active_member(g.space_id, auth.uid())), jsonb_build_object('active', false))
$$;

-- O destinatário busca o ponto: revalida grant, vínculo e validade agora, sem depender de limpeza.
create or replace function public.partner_location() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select jsonb_build_object('status', 'ok', 'mode', g.mode, 'lat', l.lat, 'lon', l.lon,
             'accuracy_m', l.accuracy_m, 'captured_at', l.captured_at, 'expires_at', l.expires_at,
             'age_seconds', extract(epoch from now() - l.captured_at)::int, 'grant_expires_at', g.expires_at)
           from public.location_grants g
           join public.location_sessions s on s.grant_id = g.id and s.state = 'active'
           join public.latest_locations l on l.session_id = s.id
          where g.viewer_id = auth.uid() and g.state = 'active' and g.expires_at > now() and l.expires_at > now()
            and public.dc_is_active_member(g.space_id, auth.uid()) and public.dc_is_active_member(g.space_id, g.owner_id)
          order by l.captured_at desc limit 1), jsonb_build_object('status', 'none'))
$$;

-- ===========================================================================
-- Contexto, cuidados, cartas, preparo da visita e fase do casal (seção 14)
-- ===========================================================================
create table public.context_cards (
  owner_id uuid primary key references public.profiles(id),
  space_id uuid not null references public.couple_spaces(id),
  body text not null check (char_length(body) between 1 and 140),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create or replace function public.set_context_card(p_body text, p_hours integer) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  v_space uuid := public.dc_active_space_of(v_uid);
  v_body text := public.dc_clean_text(coalesce(p_body, ''));
begin
  if v_space is null then return jsonb_build_object('status', 'bond_not_active'); end if;
  if v_body = '' then delete from public.context_cards where owner_id = v_uid; return jsonb_build_object('status', 'ok'); end if;
  if char_length(v_body) > 140 then perform public.dc_raise('text_too_long'); end if;
  if p_hours not between 1 and 48 then perform public.dc_raise('invalid_duration'); end if;
  insert into public.context_cards(owner_id, space_id, body, expires_at)
  values (v_uid, v_space, v_body, now() + make_interval(hours => p_hours))
  on conflict (owner_id) do update set space_id = excluded.space_id, body = excluded.body, expires_at = excluded.expires_at,
    created_at = now();
  return jsonb_build_object('status', 'ok');
end $$;

create or replace function public.couple_context() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'mine', (select jsonb_build_object('body', body, 'expires_at', expires_at) from public.context_cards
              where owner_id = auth.uid() and expires_at > now() and space_id = public.dc_active_space_of(auth.uid())),
    'partner', (select jsonb_build_object('body', body, 'expires_at', expires_at) from public.context_cards
              where owner_id = public.dc_partner_of(auth.uid()) and expires_at > now()
                and space_id = public.dc_active_space_of(auth.uid())),
    'phase', (select phase from public.couple_spaces where id = public.dc_active_space_of(auth.uid())))
$$;

create table public.care_preferences (
  id uuid primary key,
  owner_id uuid not null references public.profiles(id),
  space_id uuid references public.couple_spaces(id),
  visibility text not null check (visibility in ('private', 'shared')),
  category text not null check (category in ('food', 'comfort', 'gifts', 'avoid', 'other')),
  body text not null check (char_length(body) between 1 and 300),
  version integer not null default 1,
  updated_at timestamptz not null default now(),
  check (visibility = 'private' or space_id is not null)
);

create or replace function public.save_care(p_id uuid, p_visibility text, p_category text, p_body text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  v_space uuid := public.dc_active_space_of(v_uid);
  v_body text := public.dc_clean_text(coalesce(p_body, ''));
begin
  if char_length(v_body) not between 1 and 300 then perform public.dc_raise('text_too_long'); end if;
  if p_visibility = 'shared' and v_space is null then return jsonb_build_object('status', 'bond_not_active'); end if;
  if exists (select 1 from public.care_preferences where id = p_id and owner_id <> v_uid) then perform public.dc_raise('not_found'); end if;
  insert into public.care_preferences(id, owner_id, space_id, visibility, category, body)
  values (p_id, v_uid, case when p_visibility = 'shared' then v_space end, p_visibility, p_category, v_body)
  on conflict (id) do update set visibility = excluded.visibility, space_id = excluded.space_id, category = excluded.category,
    body = excluded.body, version = public.care_preferences.version + 1, updated_at = now();
  return jsonb_build_object('status', 'ok');
end $$;

create or replace function public.delete_care(p_id uuid) returns jsonb
language sql security definer set search_path = public, pg_temp as $$
  delete from public.care_preferences where id = p_id and owner_id = auth.uid();
  select jsonb_build_object('status', 'deleted');
$$;

create or replace function public.list_care() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'mine', c.owner_id = auth.uid(), 'visibility', c.visibility,
           'category', c.category, 'body', c.body, 'updated_at', c.updated_at) order by c.owner_id = auth.uid() desc, c.category, c.updated_at), '[]'::jsonb)
  from public.care_preferences c
  where c.owner_id = auth.uid() or (c.visibility = 'shared' and public.dc_is_active_member(c.space_id, auth.uid()))
$$;

create table public.letters (
  id uuid primary key,
  author_id uuid not null references public.profiles(id),
  space_id uuid references public.couple_spaces(id),
  recipient_id uuid references public.profiles(id),
  title text not null check (char_length(title) between 1 and 100),
  body text not null check (char_length(body) between 1 and 2000),
  occasion text check (occasion is null or char_length(occasion) <= 60),
  deliver_at timestamptz,
  state text not null default 'draft' check (state in ('draft', 'scheduled', 'delivered', 'cancelled')),
  delivered_at timestamptz,
  version integer not null default 1,
  created_at timestamptz not null default now()
);
create index letters_due on public.letters(deliver_at) where state = 'scheduled';

-- Entrega revalida conta, vínculo e destinatário. Espaço encerrado cancela.
create or replace function public.dc_deliver_letters() returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare l public.letters; n integer := 0;
begin
  for l in select * from public.letters where state = 'scheduled' and deliver_at <= now() for update skip locked loop
    if public.dc_is_active_member(l.space_id, l.author_id) and public.dc_is_active_member(l.space_id, l.recipient_id) then
      update public.letters set state = 'delivered', delivered_at = now() where id = l.id;
      perform public.dc_enqueue_notification(l.recipient_id, l.space_id, 'letter', l.id, null, now(), now() + interval '2 days');
      n := n + 1;
    else
      update public.letters set state = 'cancelled' where id = l.id;
    end if;
  end loop;
  return n;
end $$;

create or replace function public.save_letter(p_id uuid, p_base_version integer, p_title text, p_body text, p_occasion text)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  v_title text := public.dc_clean_text(coalesce(p_title, ''));
  v_body text := public.dc_clean_text(coalesce(p_body, ''));
  l public.letters;
begin
  if char_length(v_title) not between 1 and 100 then perform public.dc_raise('invalid_title'); end if;
  if char_length(v_body) not between 1 and 2000 then perform public.dc_raise('text_too_long'); end if;
  select * into l from public.letters where id = p_id for update;
  if l.id is null then
    insert into public.letters(id, author_id, title, body, occasion)
    values (p_id, v_uid, v_title, v_body, nullif(public.dc_clean_text(coalesce(p_occasion, '')), ''));
  elsif l.author_id <> v_uid then perform public.dc_raise('not_found');
  elsif p_base_version is not null then
    if l.state <> 'draft' then return jsonb_build_object('status', 'not_draft'); end if;
    if l.version <> p_base_version then return jsonb_build_object('status', 'version_conflict'); end if;
    update public.letters set title = v_title, body = v_body, occasion = nullif(public.dc_clean_text(coalesce(p_occasion, '')), ''),
      version = version + 1 where id = p_id;
  end if;
  return jsonb_build_object('status', 'ok');
end $$;

create or replace function public.schedule_letter(p_id uuid, p_deliver_at timestamptz) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  v_space uuid := public.dc_active_space_of(v_uid);
begin
  if v_space is null then return jsonb_build_object('status', 'bond_not_active'); end if;
  if p_deliver_at is null or p_deliver_at < now() - interval '1 minute' then perform public.dc_raise('in_past'); end if;
  update public.letters set state = 'scheduled', space_id = v_space, recipient_id = public.dc_partner_of(v_uid),
    deliver_at = p_deliver_at, version = version + 1
   where id = p_id and author_id = v_uid and state in ('draft', 'scheduled');
  if not found then perform public.dc_raise('not_found'); end if;
  perform public.dc_deliver_letters();
  return jsonb_build_object('status', 'ok');
end $$;

-- Cancelar antes da entrega impede a revelação; carta já entregue não é recolhida.
create or replace function public.cancel_letter(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update public.letters set state = 'draft', space_id = null, recipient_id = null, deliver_at = null, version = version + 1
   where id = p_id and author_id = public.dc_require_user() and state = 'scheduled';
  return jsonb_build_object('status', case when found then 'ok' else 'not_cancellable' end);
end $$;

create or replace function public.delete_letter(p_id uuid) returns jsonb
language sql security definer set search_path = public, pg_temp as $$
  update public.letters set state = 'cancelled', body = '-', title = '-' where id = p_id and author_id = auth.uid() and state <> 'delivered';
  select jsonb_build_object('status', 'deleted');
$$;

create or replace function public.list_letters() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := public.dc_require_user();
begin
  perform public.dc_deliver_letters();
  return jsonb_build_object(
    'written', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'title', title, 'body', body, 'occasion', occasion,
                  'state', state, 'deliver_at', deliver_at, 'delivered_at', delivered_at, 'version', version)
                  order by created_at desc) from public.letters where author_id = v_uid and state <> 'cancelled'), '[]'::jsonb),
    'received', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'title', title, 'body', body, 'occasion', occasion,
                  'delivered_at', delivered_at) order by delivered_at desc)
                  from public.letters where recipient_id = v_uid and state = 'delivered'
                    and public.dc_is_active_member(space_id, v_uid)), '[]'::jsonb),
    -- Só a contagem de cartas a caminho, sem título nem data: não estraga a surpresa.
    'incoming', (select count(*) from public.letters where recipient_id = v_uid and state = 'scheduled'
                   and public.dc_is_active_member(space_id, v_uid)));
end $$;

-- Preparação da visita: contribuições identificadas por autor dentro de um plano.
create table public.plan_visit_notes (
  id uuid primary key,
  plan_id uuid not null references public.plans(id),
  author_id uuid not null references public.profiles(id),
  kind text not null check (kind in ('arrival', 'pickup', 'stay', 'link', 'note')),
  body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now(),
  deleted boolean not null default false
);
create index plan_visit_notes_plan on public.plan_visit_notes(plan_id);

create or replace function public.add_visit_note(p_id uuid, p_plan_id uuid, p_kind text, p_body text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  v_body text := public.dc_clean_text(coalesce(p_body, ''));
begin
  if not exists (select 1 from public.plans p where p.id = p_plan_id and public.dc_is_active_member(p.space_id, v_uid)) then
    perform public.dc_raise('not_found');
  end if;
  if char_length(v_body) not between 1 and 500 then perform public.dc_raise('text_too_long'); end if;
  if p_kind = 'link' and not public.dc_https_ok(v_body) then perform public.dc_raise('invalid_url'); end if;
  insert into public.plan_visit_notes(id, plan_id, author_id, kind, body) values (p_id, p_plan_id, v_uid, p_kind, v_body)
  on conflict (id) do nothing;
  return public.list_visit_notes(p_plan_id);
end $$;

create or replace function public.delete_visit_note(p_id uuid) returns jsonb
language sql security definer set search_path = public, pg_temp as $$
  update public.plan_visit_notes set deleted = true where id = p_id and author_id = auth.uid();
  select jsonb_build_object('status', 'deleted');
$$;

create or replace function public.list_visit_notes(p_plan_id uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'kind', n.kind, 'body', n.body, 'mine', n.author_id = auth.uid(),
           'created_at', n.created_at) order by n.created_at), '[]'::jsonb)
  from public.plan_visit_notes n join public.plans p on p.id = n.plan_id
  where n.plan_id = p_plan_id and not n.deleted and public.dc_is_active_member(p.space_id, auth.uid())
$$;

-- Fase escolhida pelo casal (não detectada por GPS). Só compõe a interface.

create or replace function public.set_couple_phase(p_phase text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_space uuid := public.dc_active_space_of(public.dc_require_user());
begin
  if p_phase not in ('apart', 'visiting', 'together') then perform public.dc_raise('invalid_state'); end if;
  if v_space is null then return jsonb_build_object('status', 'bond_not_active'); end if;
  update public.couple_spaces set phase = p_phase where id = v_space;
  return jsonb_build_object('status', 'ok', 'phase', p_phase);
end $$;

-- ===========================================================================
-- Fim do vínculo e exclusão de conta
-- ===========================================================================
create or replace function public.dc_space_end_cleanup() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_u uuid;
begin
  if new.state = 'ended' and old.state <> 'ended' then
    for v_u in select owner_id from public.location_grants where space_id = new.id and state = 'active' loop
      perform public.dc_location_stop(v_u);
    end loop;
    delete from public.context_cards where space_id = new.id;
    update public.letters set state = 'cancelled' where space_id = new.id and state = 'scheduled';
    update public.action_occurrences o set state = 'cancelled', closed_at = now()
      from public.actions a where a.id = o.action_id and a.space_id = new.id and a.visibility = 'shared' and o.state = 'pending';
  end if;
  return null;
end $$;
create trigger couple_spaces_end_cleanup after update of state on public.couple_spaces
  for each row execute function public.dc_space_end_cleanup();

create or replace function public.dc_profile_deleted_cleanup() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.deleted_at is not null and old.deleted_at is null then
    perform public.dc_location_stop(new.id);
    delete from public.context_cards where owner_id = new.id;
    delete from public.care_preferences where owner_id = new.id;
    update public.letters set state = 'cancelled', title = '-', body = '-' where author_id = new.id and state <> 'delivered';
    update public.wish_items set state = 'deleted', title = null, note = null, url = null, price_amount = null,
      price_currency = null, deleted_at = now() where author_id = new.id and state <> 'deleted';
    update public.gift_preparations set state = 'cancelled', note = null, title = '-' where owner_id = new.id;
    update public.actions set state = 'cancelled', note = null where author_id = new.id and state <> 'cancelled';
    update public.music_shares set deleted_at = now(), dedication = null, title = null, url = 'https://deleted.invalid/'
     where author_id = new.id and deleted_at is null;
  end if;
  return null;
end $$;
create trigger profiles_deleted_cleanup after update of deleted_at on public.profiles
  for each row execute function public.dc_profile_deleted_cleanup();

-- Exportação: só autoria própria; nada de surpresa preparada para mim nem localização.
alter function public.dc_export_data(uuid) rename to dc_export_data_v2;
revoke execute on function public.dc_export_data_v2(uuid) from public;
create or replace function public.dc_export_data(p_user uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select public.dc_export_data_v2(p_user) || jsonb_build_object(
    'wishes', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'kind', kind, 'title', title, 'note', note, 'url', url,
                  'visibility', visibility, 'state', state, 'created_at', created_at))
                from public.wish_items where author_id = p_user and state <> 'deleted'), '[]'::jsonb),
    'wish_interests', coalesce((select jsonb_agg(jsonb_build_object('item_id', item_id, 'interested', interested))
                from public.wish_interests where user_id = p_user), '[]'::jsonb),
    'gift_preparations', coalesce((select jsonb_agg(jsonb_build_object('title', title, 'note', note, 'state', state))
                from public.gift_preparations where owner_id = p_user), '[]'::jsonb),
    'gifts_revealed_by_me', coalesce((select jsonb_agg(jsonb_build_object('title', title, 'message', message, 'revealed_at', revealed_at))
                from public.gift_reveals where from_id = p_user), '[]'::jsonb),
    'actions', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'kind', kind, 'title', title, 'note', note,
                  'visibility', visibility, 'state', state, 'created_at', created_at))
                from public.actions where author_id = p_user), '[]'::jsonb),
    'my_completions', coalesce((select jsonb_agg(jsonb_build_object('occurrence_id', occurrence_id, 'done', done, 'at', updated_at))
                from public.action_completions where user_id = p_user), '[]'::jsonb),
    'my_action_notes', coalesce((select jsonb_agg(jsonb_build_object('kind', kind, 'body', body, 'at', created_at))
                from public.action_notes where author_id = p_user), '[]'::jsonb),
    'music', coalesce((select jsonb_agg(jsonb_build_object('url', url, 'title', title, 'dedication', dedication, 'at', created_at))
                from public.music_shares where author_id = p_user and deleted_at is null), '[]'::jsonb),
    'watch_progress', coalesce((select jsonb_agg(jsonb_build_object('title', e.title, 'unit', w.unit_key, 'seen', w.seen))
                from public.user_watch_progress w join public.watch_entries e on e.id = w.entry_id where w.user_id = p_user), '[]'::jsonb),
    'care_preferences', coalesce((select jsonb_agg(jsonb_build_object('category', category, 'body', body, 'visibility', visibility))
                from public.care_preferences where owner_id = p_user), '[]'::jsonb),
    'letters_written', coalesce((select jsonb_agg(jsonb_build_object('title', title, 'body', body, 'state', state, 'deliver_at', deliver_at))
                from public.letters where author_id = p_user and state <> 'cancelled'), '[]'::jsonb),
    'visit_notes', coalesce((select jsonb_agg(jsonb_build_object('plan_id', plan_id, 'kind', kind, 'body', body))
                from public.plan_visit_notes where author_id = p_user and not deleted), '[]'::jsonb))
$$;

-- ===========================================================================
-- Permissões
-- ===========================================================================
alter table public.music_shares enable row level security;
alter table public.watch_entries enable row level security;
alter table public.user_watch_progress enable row level security;
alter table public.watch_sharing enable row level security;
alter table public.watch_sessions enable row level security;
alter table public.watch_session_confirmations enable row level security;
alter table public.location_grants enable row level security;
alter table public.location_sessions enable row level security;
alter table public.latest_locations enable row level security;
alter table public.context_cards enable row level security;
alter table public.care_preferences enable row level security;
alter table public.letters enable row level security;
alter table public.plan_visit_notes enable row level security;

do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.proname in (
              'dc_music_provider', 'share_music', 'delete_music_share', 'list_music', 'dc_unit_key', 'dc_last_seen',
              'dc_watch_json', 'save_watch_entry', 'set_watch_progress', 'set_watch_sharing', 'propose_watch_session',
              'confirm_watch_session', 'list_watch', 'dc_location_stop', 'dc_location_open', 'dc_location_accept',
              'location_checkin', 'start_location_session', 'publish_location_point', 'renew_location_session',
              'stop_location_sharing', 'my_location_state', 'partner_location', 'set_context_card', 'couple_context',
              'save_care', 'delete_care', 'list_care', 'dc_deliver_letters', 'save_letter', 'schedule_letter',
              'cancel_letter', 'delete_letter', 'list_letters', 'add_visit_note', 'delete_visit_note', 'list_visit_notes',
              'set_couple_phase', 'dc_space_end_cleanup', 'dc_profile_deleted_cleanup', 'dc_export_data')
  loop
    execute format('revoke execute on function %s from public', f.sig);
  end loop;
end $$;

grant execute on function
  public.share_music(uuid, text, text, text, uuid), public.delete_music_share(uuid), public.list_music(),
  public.save_watch_entry(uuid, integer, text, text, text, text), public.set_watch_progress(uuid, integer, integer, boolean),
  public.set_watch_sharing(uuid, boolean, boolean), public.propose_watch_session(uuid, uuid, integer, integer, uuid),
  public.confirm_watch_session(uuid, boolean), public.list_watch(),
  public.location_checkin(double precision, double precision, double precision, timestamptz, integer),
  public.start_location_session(integer, text),
  public.publish_location_point(uuid, integer, bigint, timestamptz, double precision, double precision, double precision),
  public.renew_location_session(uuid, integer), public.stop_location_sharing(), public.my_location_state(),
  public.partner_location(),
  public.set_context_card(text, integer), public.couple_context(),
  public.save_care(uuid, text, text, text), public.delete_care(uuid), public.list_care(),
  public.save_letter(uuid, integer, text, text, text), public.schedule_letter(uuid, timestamptz),
  public.cancel_letter(uuid), public.delete_letter(uuid), public.list_letters(),
  public.add_visit_note(uuid, uuid, text, text), public.delete_visit_note(uuid), public.list_visit_notes(uuid),
  public.set_couple_phase(text)
to authenticated;
grant execute on function public.dc_music_provider(text), public.dc_unit_key(integer, integer) to authenticated;
