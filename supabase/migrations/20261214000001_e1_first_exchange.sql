-- DailyCouple, etapa E1 ("primeira troca").
-- Spec: DailyCouple-Especificacao-do-Produto v1.0, RF01-RF04, RF07, RF09 (encerrar vínculo),
-- seção 7 (estados e concorrência) e seção 9 (parâmetros V1).
--
-- Convenções
-- * Toda escrita passa por funções RPC "security definer"; as tabelas só aceitam SELECT
--   do papel authenticated, filtrado por RLS.
-- * Erros de uso lançam exceção com mensagem "dc:<codigo>" (o app traduz o código).
-- * Resultados esperados de concorrência (duplicado, conflito, já conectados) voltam como
--   jsonb {"status": ...}, nunca como exceção, para que a tentativa fique registrada.
-- * Um espaço nunca é reativado. O id do espaço é a "geração de vínculo": reconectar cria
--   outro espaço, então uma fila antiga apontando para o espaço anterior nunca chega ao novo.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Parâmetros V1 (seção 9). Mudar aqui; o app lê pelo RPC app_limits().
-- ---------------------------------------------------------------------------
create table public.app_settings (
  key text primary key,
  value jsonb not null
);
insert into public.app_settings(key, value) values
  ('invite_ttl_minutes', '2880'),          -- 48 h
  ('claim_ttl_minutes', '15'),
  ('invite_reissue_seconds', '30'),        -- intervalo mínimo entre convites
  ('pairing_failures_per_hour', '10'),     -- tentativas erradas de código/token por conta
  ('moment_text_max_graphemes', '2000'),   -- validado no app (grafemas)
  ('moment_text_max_codepoints', '8000'),  -- teto de segurança no servidor
  ('photo_max_bytes', '5242880'),          -- versão otimizada até 5 MB
  ('photo_max_side_px', '2048'),
  ('space_photo_quota', '200'),
  ('space_bytes_quota', '1073741824'),     -- 1 GB
  ('memories_page_size', '20');

create or replace function public.dc_setting_int(p_key text) returns bigint
language sql stable security definer set search_path = public, pg_temp as $$
  select (value #>> '{}')::bigint from public.app_settings where key = p_key
$$;

-- ---------------------------------------------------------------------------
-- Perfis (RF01, RF05)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 60),
  locale text not null default 'pt-BR' check (locale in ('pt-BR', 'en-US')),
  time_zone text not null,
  hour_cycle text not null default 'h23' check (hour_cycle in ('h23', 'h12')),
  city_label text check (city_label is null or char_length(city_label) <= 60),
  notify_moments boolean not null default true,
  notify_plans boolean not null default true,
  notify_reminders boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Remove controles e caracteres de formatação invisíveis, preservando ZWJ/ZWNJ
-- (necessários em emojis compostos e em algumas escritas), e normaliza para NFC.
create or replace function public.dc_clean_text(p text) returns text
language sql immutable as $$
  select normalize(
    btrim(regexp_replace(p, '[\u0000-\u0008\u000B-\u001F\u007F-\u009F​‎‏‪-‮⁠-⁯﻿]', '', 'g')),
    NFC)
$$;

create or replace function public.dc_clean_name(p text) returns text
language sql immutable as $$
  -- Nome: uma linha só, espaços repetidos colapsados.
  select regexp_replace(public.dc_clean_text(regexp_replace(p, '[\n\r\t]', ' ', 'g')), '\s{2,}', ' ', 'g')
$$;

create or replace function public.dc_require_user() returns uuid
language plpgsql stable as $$
declare v uuid := auth.uid();
begin
  if v is null then raise exception using errcode = 'P0001', message = 'dc:not_authenticated'; end if;
  return v;
end $$;

create or replace function public.save_profile(
  p_display_name text,
  p_locale text,
  p_time_zone text,
  p_hour_cycle text default 'h23',
  p_city_label text default null
) returns public.profiles
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  v_name text := public.dc_clean_name(coalesce(p_display_name, ''));
  v_city text := nullif(public.dc_clean_name(coalesce(p_city_label, '')), '');
  v_row public.profiles;
begin
  if char_length(v_name) = 0 or char_length(v_name) > 60 then
    raise exception using errcode = 'P0001', message = 'dc:invalid_name';
  end if;
  if not exists (select 1 from pg_timezone_names where name = p_time_zone) or p_time_zone not like '%/%' then
    raise exception using errcode = 'P0001', message = 'dc:invalid_time_zone';
  end if;
  insert into public.profiles(id, display_name, locale, time_zone, hour_cycle, city_label)
  values (v_uid, v_name, p_locale, p_time_zone, coalesce(p_hour_cycle, 'h23'), v_city)
  on conflict (id) do update set
    display_name = excluded.display_name,
    locale = excluded.locale,
    time_zone = excluded.time_zone,
    hour_cycle = excluded.hour_cycle,
    city_label = excluded.city_label,
    updated_at = now()
  returning * into v_row;
  return v_row;
end $$;

create or replace function public.save_notification_prefs(
  p_moments boolean, p_plans boolean, p_reminders boolean
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update public.profiles
     set notify_moments = p_moments, notify_plans = p_plans, notify_reminders = p_reminders, updated_at = now()
   where id = public.dc_require_user();
end $$;

-- ---------------------------------------------------------------------------
-- Espaço do casal e vínculo (RF02, seção 7)
-- ---------------------------------------------------------------------------
create type public.space_state as enum ('waiting_partner', 'waiting_confirmation', 'active', 'ended');
create type public.member_state as enum ('pending', 'active', 'ended');
create type public.invite_state as enum ('issued', 'claimed', 'consumed', 'expired', 'revoked');

create table public.couple_spaces (
  id uuid primary key default gen_random_uuid(),
  state public.space_state not null default 'waiting_partner',
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  activated_at timestamptz,
  ended_at timestamptz,
  ended_by uuid references public.profiles(id),
  ended_reason text check (ended_reason in ('member_ended', 'superseded', 'account_deleted')),
  version integer not null default 1
);

create table public.space_members (
  space_id uuid not null references public.couple_spaces(id),
  user_id uuid not null references public.profiles(id),
  state public.member_state not null,
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  primary key (space_id, user_id)
);
-- No máximo um vínculo ativo e um espaço em espera por pessoa. Estes índices são a
-- última barreira contra corridas; as funções também bloqueiam as linhas envolvidas.
create unique index space_members_one_active on public.space_members(user_id) where state = 'active';
create unique index space_members_one_pending on public.space_members(user_id) where state = 'pending';

create table public.pairing_invites (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.couple_spaces(id),
  issuer_id uuid not null references public.profiles(id),
  token_hash bytea not null unique,
  code_hash bytea not null unique,
  state public.invite_state not null default 'issued',
  expires_at timestamptz not null,
  claimant_id uuid references public.profiles(id),
  claim_expires_at timestamptz,
  created_at timestamptz not null default now(),
  consumed_at timestamptz
);
create index pairing_invites_space on public.pairing_invites(space_id);

-- Registro de tentativas para limitar enumeração. Não guarda token nem código.
create table public.pairing_attempts (
  id bigserial primary key,
  user_id uuid not null,
  kind text not null check (kind in ('issue', 'lookup')),
  outcome text not null,
  attempted_at timestamptz not null default now()
);
create index pairing_attempts_user_time on public.pairing_attempts(user_id, attempted_at desc);

create or replace function public.dc_is_active_member(p_space uuid, p_user uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.space_members m
    join public.couple_spaces s on s.id = m.space_id
    where m.space_id = p_space and m.user_id = p_user and m.state = 'active' and s.state = 'active')
$$;

create or replace function public.dc_active_space_of(p_user uuid) returns uuid
language sql stable security definer set search_path = public, pg_temp as $$
  select m.space_id from public.space_members m
  join public.couple_spaces s on s.id = m.space_id
  where m.user_id = p_user and m.state = 'active' and s.state = 'active'
$$;

create or replace function public.dc_partner_of(p_user uuid) returns uuid
language sql stable security definer set search_path = public, pg_temp as $$
  select o.user_id from public.space_members o
  where o.space_id = public.dc_active_space_of(p_user) and o.user_id <> p_user and o.state = 'active'
$$;

create or replace function public.dc_hash(p text) returns bytea
language sql immutable as $$ select digest(p, 'sha256') $$;

create or replace function public.dc_normalize_code(p text) returns text
language sql immutable as $$ select upper(regexp_replace(coalesce(p, ''), '[^A-Za-z0-9]', '', 'g')) $$;

create or replace function public.dc_random_code(p_len int) returns text
language plpgsql volatile as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; -- sem 0/O, 1/I/L
  out text := '';
  b int;
begin
  while char_length(out) < p_len loop
    b := get_byte(gen_random_bytes(1), 0);
    if b < 248 then -- 248 = 8 * 31, evita viés do módulo
      out := out || substr(alphabet, (b % 31) + 1, 1);
    end if;
  end loop;
  return out;
end $$;

create or replace function public.dc_check_lookup_rate(p_user uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select count(*) < public.dc_setting_int('pairing_failures_per_hour')
  from public.pairing_attempts
  where user_id = p_user and kind = 'lookup' and outcome <> 'ok'
    and attempted_at > now() - interval '1 hour'
$$;

-- Cria (ou reemite) o convite do espaço em espera da pessoa. Emitir outro revoga o anterior.
-- Retorna o token e o código em texto UMA vez; o banco guarda só os hashes.
create or replace function public.create_invite() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  v_space uuid;
  v_token text;
  v_code text;
  v_expires timestamptz;
  v_last timestamptz;
begin
  perform 1 from public.profiles where id = v_uid for update;
  if not found then raise exception using errcode = 'P0001', message = 'dc:profile_required'; end if;
  if public.dc_active_space_of(v_uid) is not null then
    raise exception using errcode = 'P0001', message = 'dc:already_bonded';
  end if;

  select max(attempted_at) into v_last from public.pairing_attempts
   where user_id = v_uid and kind = 'issue';
  if v_last is not null and v_last > now() - (public.dc_setting_int('invite_reissue_seconds') * interval '1 second') then
    return jsonb_build_object('status', 'too_soon',
      'retry_at', v_last + (public.dc_setting_int('invite_reissue_seconds') * interval '1 second'));
  end if;

  select m.space_id into v_space from public.space_members m
   where m.user_id = v_uid and m.state = 'pending';
  if v_space is null then
    insert into public.couple_spaces(created_by) values (v_uid) returning id into v_space;
    insert into public.space_members(space_id, user_id, state) values (v_space, v_uid, 'pending');
  else
    update public.couple_spaces set state = 'waiting_partner', version = version + 1 where id = v_space;
  end if;

  update public.pairing_invites set state = 'revoked'
   where space_id = v_space and state in ('issued', 'claimed');

  v_token := translate(encode(gen_random_bytes(24), 'base64'), '+/=', '-_');
  v_code := public.dc_random_code(8);
  v_expires := now() + (public.dc_setting_int('invite_ttl_minutes') * interval '1 minute');

  insert into public.pairing_invites(space_id, issuer_id, token_hash, code_hash, expires_at)
  values (v_space, v_uid, public.dc_hash(v_token), public.dc_hash(v_code), v_expires);
  insert into public.pairing_attempts(user_id, kind, outcome) values (v_uid, 'issue', 'ok');

  return jsonb_build_object('status', 'ok', 'space_id', v_space, 'token', v_token,
    'code', v_code, 'expires_at', v_expires);
end $$;

create or replace function public.revoke_invite() returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := public.dc_require_user();
begin
  update public.pairing_invites i set state = 'revoked'
   where i.issuer_id = v_uid and i.state in ('issued', 'claimed');
  update public.couple_spaces s set state = 'waiting_partner', version = version + 1
   where s.created_by = v_uid and s.state = 'waiting_confirmation';
end $$;

-- Encontra o convite pelo token do link ou pelo código manual. Conta falhas para limitar
-- enumeração. Nunca grava o segredo.
create or replace function public.dc_find_invite(p_uid uuid, p_secret text, p_lock boolean)
returns public.pairing_invites
language plpgsql security definer set search_path = public, pg_temp as $$
declare v public.pairing_invites;
begin
  if p_lock then
    select * into v from public.pairing_invites
     where token_hash = public.dc_hash(p_secret) or code_hash = public.dc_hash(public.dc_normalize_code(p_secret))
     for update;
  else
    select * into v from public.pairing_invites
     where token_hash = public.dc_hash(p_secret) or code_hash = public.dc_hash(public.dc_normalize_code(p_secret));
  end if;
  return v;
end $$;

-- Estado "efetivo" considerando prazos (expiração é preguiçosa).
create or replace function public.dc_invite_effective_state(v public.pairing_invites) returns text
language sql stable as $$
  select case
    when v.state in ('consumed', 'revoked') then v.state::text
    when v.expires_at <= now() then 'expired'
    when v.state = 'claimed' and v.claim_expires_at <= now() then 'issued'
    else v.state::text end
$$;

-- Prévia mínima (S05): só o nome de quem convidou e o estado. Nada de conteúdo do espaço.
create or replace function public.preview_invite(p_secret text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  v public.pairing_invites;
  v_state text;
begin
  if not public.dc_check_lookup_rate(v_uid) then
    return jsonb_build_object('status', 'rate_limited');
  end if;
  v := public.dc_find_invite(v_uid, p_secret, false);
  if v.id is null then
    insert into public.pairing_attempts(user_id, kind, outcome) values (v_uid, 'lookup', 'not_found');
    return jsonb_build_object('status', 'not_found');
  end if;
  insert into public.pairing_attempts(user_id, kind, outcome) values (v_uid, 'lookup', 'ok');
  v_state := public.dc_invite_effective_state(v);
  return jsonb_build_object(
    'status', case when v.issuer_id = v_uid then 'own_invite' else v_state end,
    'issuer_name', (select display_name from public.profiles where id = v.issuer_id),
    'expires_at', v.expires_at,
    'claimed_by_other', v_state = 'claimed' and v.claimant_id <> v_uid);
end $$;

-- Quem recebe pede a conexão (reivindica). Reserva por 15 min; não libera conteúdo.
create or replace function public.claim_invite(p_secret text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  v public.pairing_invites;
  v_state text;
  v_claim_until timestamptz;
begin
  perform 1 from public.profiles where id = v_uid;
  if not found then raise exception using errcode = 'P0001', message = 'dc:profile_required'; end if;
  if not public.dc_check_lookup_rate(v_uid) then
    return jsonb_build_object('status', 'rate_limited');
  end if;

  v := public.dc_find_invite(v_uid, p_secret, true);
  if v.id is null then
    insert into public.pairing_attempts(user_id, kind, outcome) values (v_uid, 'lookup', 'not_found');
    return jsonb_build_object('status', 'not_found');
  end if;
  insert into public.pairing_attempts(user_id, kind, outcome) values (v_uid, 'lookup', 'ok');

  if v.issuer_id = v_uid then return jsonb_build_object('status', 'own_invite'); end if;

  if public.dc_partner_of(v_uid) = v.issuer_id then
    return jsonb_build_object('status', 'already_connected', 'space_id', public.dc_active_space_of(v_uid));
  end if;
  if public.dc_active_space_of(v_uid) is not null then
    return jsonb_build_object('status', 'already_bonded');
  end if;

  v_state := public.dc_invite_effective_state(v);
  if v_state = 'claimed' and v.claimant_id <> v_uid then
    return jsonb_build_object('status', 'claimed_by_other');
  end if;
  if v_state not in ('issued', 'claimed') then
    return jsonb_build_object('status', v_state); -- expired | consumed | revoked
  end if;

  v_claim_until := least(now() + (public.dc_setting_int('claim_ttl_minutes') * interval '1 minute'), v.expires_at);
  update public.pairing_invites
     set state = 'claimed', claimant_id = v_uid, claim_expires_at = v_claim_until
   where id = v.id;
  update public.couple_spaces set state = 'waiting_confirmation', version = version + 1
   where id = v.space_id and state <> 'active';

  return jsonb_build_object('status', 'claimed', 'invite_id', v.id,
    'claim_expires_at', v_claim_until,
    'issuer_name', (select display_name from public.profiles where id = v.issuer_id));
end $$;

-- O emissor vê o pedido pendente (S04 "solicitação recebida").
create or replace function public.pending_claim() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('invite_id', i.id, 'claimant_name', p.display_name,
           'claim_expires_at', i.claim_expires_at, 'expires_at', i.expires_at)
  from public.pairing_invites i
  join public.profiles p on p.id = i.claimant_id
  where i.issuer_id = auth.uid() and i.state = 'claimed'
    and i.claim_expires_at > now() and i.expires_at > now()
  order by i.created_at desc limit 1
$$;

-- O emissor confirma que é a pessoa esperada. Ativação indivisível (RF02).
create or replace function public.confirm_pairing(p_invite_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  v public.pairing_invites;
  v_space public.couple_spaces;
  v_members int;
  v_claimant uuid;
begin
  select * into v from public.pairing_invites where id = p_invite_id;
  if v.id is null or v.issuer_id <> v_uid then
    raise exception using errcode = 'P0001', message = 'dc:invite_not_found';
  end if;

  -- Ordem fixa de bloqueio: primeiro as duas pessoas (por id), depois convite e espaço.
  -- Assim convites cruzados entre os mesmos usuários, ou duas confirmações para o mesmo
  -- reivindicante, ficam serializados e o segundo vê o vínculo já criado.
  v_claimant := v.claimant_id;
  perform 1 from public.profiles where id in (v.issuer_id, v_claimant) order by id for update;
  select * into v from public.pairing_invites where id = p_invite_id for update;
  if v.claimant_id is distinct from v_claimant then
    return jsonb_build_object('status', 'claim_changed');
  end if;
  if v.claimant_id is not null and public.dc_partner_of(v_uid) = v.claimant_id then
    return jsonb_build_object('status', 'already_connected', 'space_id', public.dc_active_space_of(v_uid));
  end if;

  if v.state = 'consumed' then return jsonb_build_object('status', 'consumed'); end if;
  if v.state = 'revoked' then return jsonb_build_object('status', 'revoked'); end if;
  if v.expires_at <= now() then return jsonb_build_object('status', 'expired'); end if;
  if v.state <> 'claimed' or v.claimant_id is null then
    return jsonb_build_object('status', 'no_claim');
  end if;
  if v.claim_expires_at <= now() then return jsonb_build_object('status', 'claim_expired'); end if;

  select * into v_space from public.couple_spaces where id = v.space_id for update;
  if v_space.state in ('active', 'ended') then
    return jsonb_build_object('status', 'space_unavailable');
  end if;
  if public.dc_active_space_of(v_uid) is not null then
    return jsonb_build_object('status', 'already_bonded');
  end if;
  if public.dc_active_space_of(v.claimant_id) is not null then
    return jsonb_build_object('status', 'claimant_already_bonded');
  end if;
  if not exists (select 1 from public.space_members
                  where space_id = v.space_id and user_id = v_uid and state = 'pending') then
    return jsonb_build_object('status', 'space_unavailable');
  end if;
  select count(*) into v_members from public.space_members
   where space_id = v.space_id and state <> 'ended';
  if v_members <> 1 then return jsonb_build_object('status', 'space_full'); end if;

  -- O espaço em espera de quem recebeu (se houver) deixa de existir: vale o primeiro vínculo.
  update public.pairing_invites set state = 'revoked'
   where state in ('issued', 'claimed')
     and space_id in (select space_id from public.space_members where user_id = v.claimant_id and state = 'pending');
  update public.couple_spaces set state = 'ended', ended_at = now(), ended_reason = 'superseded', version = version + 1
   where id in (select space_id from public.space_members where user_id = v.claimant_id and state = 'pending');
  update public.space_members set state = 'ended', left_at = now()
   where user_id = v.claimant_id and state = 'pending';

  -- Outros convites/claims abertos envolvendo o emissor também deixam de valer.
  update public.pairing_invites set state = 'revoked'
   where id <> v.id and state in ('issued', 'claimed')
     and (issuer_id in (v_uid, v.claimant_id) or claimant_id in (v_uid, v.claimant_id));

  update public.space_members set state = 'active', joined_at = now()
   where space_id = v.space_id and user_id = v_uid;
  insert into public.space_members(space_id, user_id, state) values (v.space_id, v.claimant_id, 'active');
  update public.couple_spaces set state = 'active', activated_at = now(), version = version + 1
   where id = v.space_id;
  update public.pairing_invites set state = 'consumed', consumed_at = now() where id = v.id;

  return jsonb_build_object('status', 'active', 'space_id', v.space_id);
end $$;

-- O emissor não reconhece quem pediu: o convite é revogado e é preciso emitir outro.
create or replace function public.decline_claim(p_invite_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := public.dc_require_user();
begin
  update public.pairing_invites set state = 'revoked'
   where id = p_invite_id and issuer_id = v_uid and state = 'claimed';
  update public.couple_spaces s set state = 'waiting_partner', version = version + 1
   from public.pairing_invites i
   where i.id = p_invite_id and i.issuer_id = v_uid and s.id = i.space_id and s.state = 'waiting_confirmation';
end $$;

-- Encerrar vínculo (RF09, Fluxo C). Não exige aprovação do parceiro.
create or replace function public.end_space(p_space_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  v_space public.couple_spaces;
begin
  perform 1 from public.profiles where id in (
    select user_id from public.space_members where space_id = p_space_id) order by id for update;
  select * into v_space from public.couple_spaces where id = p_space_id for update;
  if v_space.id is null or not exists (
      select 1 from public.space_members where space_id = p_space_id and user_id = v_uid) then
    raise exception using errcode = 'P0001', message = 'dc:space_not_found';
  end if;
  if v_space.state = 'ended' then return jsonb_build_object('status', 'ended'); end if;

  update public.couple_spaces
     set state = 'ended', ended_at = now(), ended_by = v_uid, ended_reason = 'member_ended', version = version + 1
   where id = p_space_id;
  update public.space_members set state = 'ended', left_at = now()
   where space_id = p_space_id and state <> 'ended';
  update public.pairing_invites set state = 'revoked'
   where space_id = p_space_id and state in ('issued', 'claimed');
  -- E2/E3: cancelar planos e invalidar avisos pendentes deste espaço aqui.
  return jsonb_build_object('status', 'ended');
end $$;

-- Estado atual da pessoa para a navegação do app: sem espaço, esperando, ativo.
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
                      'time_zone', p.time_zone, 'city_label', p.city_label)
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
-- Momentos, mídia e reações (RF03, RF04, RF07)
-- ---------------------------------------------------------------------------
create sequence public.dc_change_seq;

create type public.media_state as enum ('pending', 'attached', 'deleted');

create table public.media_assets (
  id uuid primary key,                   -- gerado pelo app, faz parte do caminho do objeto
  owner_id uuid not null references public.profiles(id),
  space_id uuid not null references public.couple_spaces(id),
  object_path text not null unique,
  state public.media_state not null default 'pending',
  bytes bigint,
  mime text,
  moment_id uuid,
  created_at timestamptz not null default now()
);

create type public.moment_state as enum ('published', 'deleted');

create table public.moments (
  id uuid primary key,                   -- identidade estável gerada pelo app (idempotência)
  author_id uuid not null references public.profiles(id),
  space_id uuid not null references public.couple_spaces(id),
  state public.moment_state not null default 'published',
  body text,                             -- nulo no tombstone
  media_id uuid references public.media_assets(id),
  content_hash bytea not null,           -- detecta "mesma chave, outro conteúdo"
  published_at timestamptz not null default now(),
  published_seq bigint not null default nextval('public.dc_change_seq'), -- ordem do mural/memórias
  change_seq bigint not null default nextval('public.dc_change_seq'),    -- sincronização incremental
  deleted_at timestamptz,
  check (state = 'deleted' or body is not null or media_id is not null)
);
create index moments_space_feed on public.moments(space_id, published_seq desc) where state = 'published';
create index moments_space_changes on public.moments(space_id, change_seq);
create index moments_author on public.moments(author_id, published_seq desc);

create table public.reactions (
  moment_id uuid not null references public.moments(id),
  user_id uuid not null references public.profiles(id),
  active boolean not null,
  version integer not null default 1,
  updated_at timestamptz not null default now(),
  change_seq bigint not null default nextval('public.dc_change_seq'),
  primary key (moment_id, user_id)
);

-- Bucket privado. Fotos só saem por URL assinada de curta duração, que passa por RLS.
insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('moments', 'moments', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Reserva o caminho de uma foto antes do upload. Só para vínculo ativo.
create or replace function public.register_media(p_media_id uuid, p_space_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  v_path text := p_space_id::text || '/' || v_uid::text || '/' || p_media_id::text;
  v public.media_assets;
  v_count bigint;
  v_bytes bigint;
begin
  if not public.dc_is_active_member(p_space_id, v_uid) then
    return jsonb_build_object('status', 'bond_not_active');
  end if;
  select * into v from public.media_assets where id = p_media_id;
  if v.id is not null then
    if v.owner_id <> v_uid or v.space_id <> p_space_id then
      raise exception using errcode = 'P0001', message = 'dc:media_conflict';
    end if;
    return jsonb_build_object('status', 'ok', 'path', v.object_path);
  end if;
  select count(*), coalesce(sum(bytes), 0) into v_count, v_bytes
    from public.media_assets where space_id = p_space_id and state = 'attached';
  if v_count >= public.dc_setting_int('space_photo_quota') or v_bytes >= public.dc_setting_int('space_bytes_quota') then
    return jsonb_build_object('status', 'quota_reached');
  end if;
  insert into public.media_assets(id, owner_id, space_id, object_path)
  values (p_media_id, v_uid, p_space_id, v_path);
  return jsonb_build_object('status', 'ok', 'path', v_path);
end $$;

-- Publicar (RF03). Idempotente pela identidade do app; sem ressurreição; sem retarget.
create or replace function public.publish_moment(
  p_id uuid, p_space_id uuid, p_body text, p_media_id uuid default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  v_body text := nullif(public.dc_clean_text(coalesce(p_body, '')), '');
  v_hash bytea;
  v_existing public.moments;
  v_media public.media_assets;
  v_obj record;
  v_row public.moments;
begin
  v_hash := public.dc_hash(coalesce(p_space_id::text, '') || '|' || coalesce(v_body, '') || '|' || coalesce(p_media_id::text, ''));

  -- 1) Mesma identidade já vista: devolve o resultado original (regras 1 e 2 da seção 7).
  select * into v_existing from public.moments where id = p_id for update;
  if v_existing.id is not null then
    if v_existing.author_id <> v_uid then
      raise exception using errcode = 'P0001', message = 'dc:id_conflict';
    end if;
    if v_existing.state = 'deleted' then
      return jsonb_build_object('status', 'deleted', 'id', p_id);
    end if;
    if v_existing.content_hash <> v_hash then
      return jsonb_build_object('status', 'conflict', 'id', p_id);
    end if;
    return jsonb_build_object('status', 'published', 'id', p_id, 'duplicate', true,
      'published_at', v_existing.published_at, 'published_seq', v_existing.published_seq);
  end if;

  -- 2) Só publica no espaço/geração declarado, e só se o vínculo segue ativo (regra 3).
  if not public.dc_is_active_member(p_space_id, v_uid) then
    return jsonb_build_object('status', 'bond_not_active', 'id', p_id);
  end if;
  if v_body is null and p_media_id is null then
    raise exception using errcode = 'P0001', message = 'dc:empty_moment';
  end if;
  if v_body is not null and char_length(v_body) > public.dc_setting_int('moment_text_max_codepoints') then
    raise exception using errcode = 'P0001', message = 'dc:text_too_long';
  end if;

  -- 3) Foto: precisa estar no armazenamento privado, no caminho reservado, dentro do limite.
  if p_media_id is not null then
    select * into v_media from public.media_assets where id = p_media_id for update;
    if v_media.id is null or v_media.owner_id <> v_uid or v_media.space_id <> p_space_id
       or v_media.state <> 'pending' then
      raise exception using errcode = 'P0001', message = 'dc:media_invalid';
    end if;
    select (o.metadata->>'size')::bigint as size, o.metadata->>'mimetype' as mime into v_obj
      from storage.objects o where o.bucket_id = 'moments' and o.name = v_media.object_path;
    if not found then
      return jsonb_build_object('status', 'media_missing', 'id', p_id);
    end if;
    if v_obj.size is null or v_obj.size > public.dc_setting_int('photo_max_bytes')
       or v_obj.mime not in ('image/jpeg', 'image/png', 'image/webp') then
      raise exception using errcode = 'P0001', message = 'dc:media_invalid';
    end if;
    update public.media_assets set state = 'attached', bytes = v_obj.size, mime = v_obj.mime, moment_id = p_id
     where id = p_media_id;
  end if;

  insert into public.moments(id, author_id, space_id, body, media_id, content_hash)
  values (p_id, v_uid, p_space_id, v_body, p_media_id, v_hash)
  returning * into v_row;

  return jsonb_build_object('status', 'published', 'id', p_id, 'duplicate', false,
    'published_at', v_row.published_at, 'published_seq', v_row.published_seq);
end $$;

-- Excluir (RF03): tira de todas as telas e revoga leituras futuras da mídia.
-- Mantém um tombstone sem conteúdo pela vida da conta (regra 2).
create or replace function public.delete_moment(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  v public.moments;
begin
  select * into v from public.moments where id = p_id for update;
  if v.id is null then
    -- Exclusão de algo que nunca chegou: grava o tombstone para que um retry atrasado
    -- da criação não o recrie.
    insert into public.moments(id, author_id, space_id, state, content_hash, deleted_at)
    select p_id, v_uid, s.id, 'deleted', '\x00'::bytea, now()
      from public.couple_spaces s
     where s.id = coalesce(public.dc_active_space_of(v_uid),
                           (select m.space_id from public.space_members m where m.user_id = v_uid
                             order by m.joined_at desc limit 1))
    on conflict (id) do nothing;
    return jsonb_build_object('status', 'deleted', 'id', p_id);
  end if;
  if v.author_id <> v_uid then raise exception using errcode = 'P0001', message = 'dc:not_author'; end if;
  if v.state = 'deleted' then return jsonb_build_object('status', 'deleted', 'id', p_id); end if;

  update public.moments
     set state = 'deleted', body = null, media_id = null, deleted_at = now(),
         change_seq = nextval('public.dc_change_seq')
   where id = p_id;
  update public.media_assets set state = 'deleted' where id = v.media_id;
  update public.reactions set active = false, version = version + 1, updated_at = now(),
         change_seq = nextval('public.dc_change_seq')
   where moment_id = p_id and active;
  -- Um job de limpeza remove o objeto do Storage (API do Storage, não SQL).
  return jsonb_build_object('status', 'deleted', 'id', p_id);
end $$;

-- Reação (RF04): estado desejado explícito + versão de base. Repetir não alterna.
create or replace function public.set_reaction(p_moment_id uuid, p_active boolean, p_base_version integer)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  v_m public.moments;
  v_r public.reactions;
begin
  select * into v_m from public.moments where id = p_moment_id;
  if v_m.id is null or v_m.state <> 'published' or not public.dc_is_active_member(v_m.space_id, v_uid) then
    return jsonb_build_object('status', 'unavailable');
  end if;
  if v_m.author_id = v_uid then
    raise exception using errcode = 'P0001', message = 'dc:own_moment';
  end if;

  select * into v_r from public.reactions where moment_id = p_moment_id and user_id = v_uid for update;
  if v_r.moment_id is null then
    if coalesce(p_base_version, 0) <> 0 then
      return jsonb_build_object('status', 'conflict', 'active', false, 'version', 0);
    end if;
    if not p_active then
      return jsonb_build_object('status', 'ok', 'active', false, 'version', 0);
    end if;
    insert into public.reactions(moment_id, user_id, active) values (p_moment_id, v_uid, true)
    on conflict do nothing
    returning * into v_r;
    if v_r.moment_id is null then -- outra requisição inseriu entre o select e o insert
      select * into v_r from public.reactions where moment_id = p_moment_id and user_id = v_uid;
      return jsonb_build_object('status', case when v_r.active = p_active then 'ok' else 'conflict' end,
        'active', v_r.active, 'version', v_r.version);
    end if;
    return jsonb_build_object('status', 'ok', 'active', v_r.active, 'version', v_r.version);
  end if;

  if v_r.active = p_active then -- já está no estado pedido: idempotente
    return jsonb_build_object('status', 'ok', 'active', v_r.active, 'version', v_r.version);
  end if;
  if v_r.version <> coalesce(p_base_version, -1) then
    return jsonb_build_object('status', 'conflict', 'active', v_r.active, 'version', v_r.version);
  end if;
  update public.reactions
     set active = p_active, version = version + 1, updated_at = now(), change_seq = nextval('public.dc_change_seq')
   where moment_id = p_moment_id and user_id = v_uid
  returning * into v_r;
  return jsonb_build_object('status', 'ok', 'active', v_r.active, 'version', v_r.version);
end $$;

-- Mural/Memórias (RF07): paginação por cursor (published_seq), mais recente primeiro.
-- Cursor estável: novas publicações têm seq maior e não deslocam páginas já lidas.
create or replace function public.list_moments(p_before_seq bigint default null, p_limit int default null)
returns table (
  id uuid, author_id uuid, body text, media_path text, published_at timestamptz,
  published_seq bigint, my_reaction_active boolean, my_reaction_version integer,
  partner_reacted boolean
)
language sql stable security definer set search_path = public, pg_temp as $$
  select m.id, m.author_id, m.body, a.object_path, m.published_at, m.published_seq,
         coalesce(mine.active, false), coalesce(mine.version, 0),
         exists (select 1 from public.reactions r
                  where r.moment_id = m.id and r.user_id <> auth.uid() and r.active)
  from public.moments m
  left join public.media_assets a on a.id = m.media_id and a.state = 'attached'
  left join public.reactions mine on mine.moment_id = m.id and mine.user_id = auth.uid()
  where m.space_id = public.dc_active_space_of(auth.uid())
    and m.state = 'published'
    and (p_before_seq is null or m.published_seq < p_before_seq)
  order by m.published_seq desc
  limit least(coalesce(p_limit, public.dc_setting_int('memories_page_size')::int), 50)
$$;

-- Alterações desde um cursor, incluindo remoções (tombstones).
create or replace function public.sync_moments(p_since_change_seq bigint)
returns table (id uuid, state public.moment_state, change_seq bigint)
language sql stable security definer set search_path = public, pg_temp as $$
  select m.id, m.state, greatest(m.change_seq, coalesce(max(r.change_seq), 0))
  from public.moments m
  left join public.reactions r on r.moment_id = m.id
  where m.space_id = public.dc_active_space_of(auth.uid())
  group by m.id
  having greatest(m.change_seq, coalesce(max(r.change_seq), 0)) > p_since_change_seq
  order by 3
  limit 500
$$;

create or replace function public.app_limits() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_object_agg(key, value) from public.app_settings
$$;

-- ---------------------------------------------------------------------------
-- RLS: leitura direta mínima; escrita só por RPC.
-- ---------------------------------------------------------------------------
alter table public.app_settings enable row level security;
alter table public.profiles enable row level security;
alter table public.couple_spaces enable row level security;
alter table public.space_members enable row level security;
alter table public.pairing_invites enable row level security;
alter table public.pairing_attempts enable row level security;
alter table public.media_assets enable row level security;
alter table public.moments enable row level security;
alter table public.reactions enable row level security;

create policy profiles_self_or_partner on public.profiles for select to authenticated
  using (id = auth.uid() or id = public.dc_partner_of(auth.uid()));
create policy spaces_member on public.couple_spaces for select to authenticated
  using (exists (select 1 from public.space_members m where m.space_id = id and m.user_id = auth.uid()));
create policy members_self_or_space on public.space_members for select to authenticated
  using (user_id = auth.uid() or public.dc_is_active_member(space_id, auth.uid()));
-- Arquivo autoral (RF09): o autor sempre lê o que escreveu; o parceiro só com vínculo ativo.
create policy moments_space_or_author on public.moments for select to authenticated
  using (author_id = auth.uid() or public.dc_is_active_member(space_id, auth.uid()));
create policy reactions_space on public.reactions for select to authenticated
  using (user_id = auth.uid() or exists (
    select 1 from public.moments m where m.id = moment_id and public.dc_is_active_member(m.space_id, auth.uid())));
create policy media_owner on public.media_assets for select to authenticated
  using (owner_id = auth.uid());
-- pairing_invites, pairing_attempts e app_settings: sem policy = sem leitura direta.

revoke all on all tables in schema public from anon, authenticated;
grant select on public.profiles, public.couple_spaces, public.space_members, public.moments,
  public.reactions, public.media_assets to authenticated;
revoke execute on all functions in schema public from public, anon;
grant execute on function
  public.save_profile(text, text, text, text, text),
  public.save_notification_prefs(boolean, boolean, boolean),
  public.create_invite(), public.revoke_invite(), public.preview_invite(text),
  public.claim_invite(text), public.pending_claim(), public.confirm_pairing(uuid),
  public.decline_claim(uuid), public.end_space(uuid), public.my_space(),
  public.register_media(uuid, uuid), public.publish_moment(uuid, uuid, text, uuid),
  public.delete_moment(uuid), public.set_reaction(uuid, boolean, integer),
  public.list_moments(bigint, int), public.sync_moments(bigint), public.app_limits()
to authenticated;
-- Funções auxiliares usadas dentro das policies precisam ser executáveis pelo papel.
grant execute on function public.dc_is_active_member(uuid, uuid), public.dc_partner_of(uuid),
  public.dc_active_space_of(uuid) to authenticated;

-- Storage: upload só no próprio caminho reservado, com vínculo ativo; leitura pelo dono
-- ou por membro ativo quando a foto está anexada a um momento publicado. As checagens ficam
-- em funções security definer porque media_assets/moments têm RLS própria.
create or replace function public.dc_can_upload_object(p_name text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.media_assets a
                 where a.object_path = p_name and a.owner_id = auth.uid() and a.state = 'pending'
                   and public.dc_is_active_member(a.space_id, auth.uid()))
$$;
create or replace function public.dc_can_read_object(p_name text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.media_assets a
                 join public.moments m on m.id = a.moment_id
                 where a.object_path = p_name and a.state = 'attached' and m.state = 'published'
                   and (a.owner_id = auth.uid() or public.dc_is_active_member(a.space_id, auth.uid())))
$$;
grant execute on function public.dc_can_upload_object(text), public.dc_can_read_object(text) to authenticated;

create policy moments_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'moments' and public.dc_can_upload_object(name));
create policy moments_read on storage.objects for select to authenticated
  using (bucket_id = 'moments' and public.dc_can_read_object(name));
