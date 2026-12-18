-- Fase C das referências (18/12/2026):
--   * Meu ciclo: registro manual e privado. Só vai para o par se a pessoa ligar o compartilhamento,
--     e o par vê apenas o registro mais recente (datas), até o horário escolhido.
--   * Minhas compras: registro manual do que foi comprado em parceiros externos (o app não vende
--     nem cobra nada; pagamento e entrega acontecem no parceiro).

create table public.cycle_entries (
  id uuid primary key,
  user_id uuid not null references public.profiles(id),
  starts_on date not null,
  ends_on date,
  created_at timestamptz not null default now(),
  check (ends_on is null or (ends_on >= starts_on and ends_on - starts_on <= 15))
);
create index cycle_entries_user on public.cycle_entries(user_id, starts_on desc);
alter table public.cycle_entries enable row level security;

create table public.care_sharing (
  user_id uuid primary key references public.profiles(id),
  share_cycle boolean not null default false,
  share_until timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.care_sharing enable row level security;

create or replace function public.save_cycle_entry(p_id uuid, p_starts_on date, p_ends_on date) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  v_today date := (now() at time zone coalesce((select time_zone from public.profiles where id = v_uid), 'UTC'))::date;
begin
  if p_starts_on is null or p_starts_on > v_today + 1 or p_starts_on < v_today - 400
     or (p_ends_on is not null and (p_ends_on < p_starts_on or p_ends_on - p_starts_on > 15)) then
    raise exception using errcode = 'P0001', message = 'dc:invalid_dates';
  end if;
  insert into public.cycle_entries(id, user_id, starts_on, ends_on) values (p_id, v_uid, p_starts_on, p_ends_on)
  on conflict (id) do update set starts_on = excluded.starts_on, ends_on = excluded.ends_on
    where public.cycle_entries.user_id = v_uid;
  if not exists (select 1 from public.cycle_entries where id = p_id and user_id = v_uid) then
    raise exception using errcode = 'P0001', message = 'dc:not_found';
  end if;
  return jsonb_build_object('status', 'ok');
end $$;

create or replace function public.delete_cycle_entry(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  delete from public.cycle_entries where id = p_id and user_id = public.dc_require_user();
  return jsonb_build_object('status', 'ok');
end $$;

-- Liga/desliga o compartilhamento do ciclo. p_until null = até desligar.
create or replace function public.set_care_sharing(p_share_cycle boolean, p_until timestamptz) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := public.dc_require_user();
begin
  if p_until is not null and (p_until <= now() or p_until > now() + interval '90 days') then
    raise exception using errcode = 'P0001', message = 'dc:invalid_dates';
  end if;
  insert into public.care_sharing(user_id, share_cycle, share_until) values (v_uid, coalesce(p_share_cycle, false), p_until)
  on conflict (user_id) do update set share_cycle = excluded.share_cycle, share_until = excluded.share_until, updated_at = now();
  return jsonb_build_object('status', 'ok');
end $$;

create or replace function public.dc_cycle_shared_now(p_user uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select share_cycle and (share_until is null or share_until > now())
                   from public.care_sharing where user_id = p_user), false)
$$;

-- Meus registros (últimos 12 meses), minha escolha de compartilhamento e o que o par compartilha.
create or replace function public.my_cycle() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  with me as (select public.dc_require_user() as uid),
  partner as (select public.dc_partner_of((select uid from me)) as pid)
  select jsonb_build_object(
    'entries', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'starts_on', starts_on, 'ends_on', ends_on) order by starts_on desc)
                         from public.cycle_entries where user_id = (select uid from me) and starts_on > current_date - 366), '[]'::jsonb),
    'sharing', (select jsonb_build_object('share_cycle', s.share_cycle and (s.share_until is null or s.share_until > now()), 'share_until', s.share_until)
                from public.care_sharing s where s.user_id = (select uid from me)),
    'partner', (select jsonb_build_object('starts_on', e.starts_on, 'ends_on', e.ends_on,
                       'share_until', (select share_until from public.care_sharing where user_id = e.user_id))
                from public.cycle_entries e join public.profiles p on p.id = e.user_id and p.deleted_at is null
                where e.user_id = (select pid from partner) and public.dc_cycle_shared_now(e.user_id)
                  and e.starts_on > current_date - 45
                order by e.starts_on desc limit 1))
$$;

create table public.purchases (
  id uuid primary key,
  user_id uuid not null references public.profiles(id),
  space_id uuid not null references public.couple_spaces(id),
  visibility text not null check (visibility in ('shared', 'private')),
  title text not null check (char_length(title) between 1 and 100),
  merchant text check (merchant is null or char_length(merchant) <= 60),
  url text check (url is null or (url ~ '^https://' and char_length(url) <= 500)),
  status text not null default 'planned' check (status in ('planned', 'ordered', 'delivered', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index purchases_space on public.purchases(space_id, created_at desc);
alter table public.purchases enable row level security;

create or replace function public.save_purchase(p_id uuid, p_visibility text, p_title text, p_merchant text, p_url text, p_status text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  v_space uuid := public.dc_active_space_of(v_uid);
  v_title text := nullif(public.dc_clean_text(coalesce(p_title, '')), '');
begin
  if v_space is null then return jsonb_build_object('status', 'bond_not_active'); end if;
  if v_title is null then raise exception using errcode = 'P0001', message = 'dc:invalid_title'; end if;
  if p_url is not null and p_url !~ '^https://' then raise exception using errcode = 'P0001', message = 'dc:invalid_link'; end if;
  insert into public.purchases(id, user_id, space_id, visibility, title, merchant, url, status)
  values (p_id, v_uid, v_space, p_visibility, v_title, nullif(trim(p_merchant), ''), nullif(trim(p_url), ''), coalesce(p_status, 'planned'))
  on conflict (id) do update set visibility = excluded.visibility, title = excluded.title, merchant = excluded.merchant,
    url = excluded.url, status = excluded.status, updated_at = now()
    where public.purchases.user_id = v_uid;
  if not exists (select 1 from public.purchases where id = p_id and user_id = v_uid) then
    raise exception using errcode = 'P0001', message = 'dc:not_found';
  end if;
  return jsonb_build_object('status', 'ok');
end $$;

create or replace function public.delete_purchase(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  delete from public.purchases where id = p_id and user_id = public.dc_require_user();
  return jsonb_build_object('status', 'ok');
end $$;

create or replace function public.list_purchases() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'mine', user_id = auth.uid(), 'visibility', visibility, 'title', title,
           'merchant', merchant, 'url', url, 'status', status, 'created_at', created_at) order by created_at desc), '[]'::jsonb)
  from public.purchases
  where space_id = public.dc_active_space_of(auth.uid())
    and (user_id = auth.uid() or visibility = 'shared')
$$;

create or replace function public.dc_care_profile_deleted() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.deleted_at is not null and old.deleted_at is null then
    delete from public.cycle_entries where user_id = new.id;
    delete from public.care_sharing where user_id = new.id;
    delete from public.purchases where user_id = new.id;
  end if;
  return new;
end $$;
revoke execute on function public.dc_care_profile_deleted() from public, authenticated;
create trigger dc_care_profile_deleted after update of deleted_at on public.profiles
  for each row execute function public.dc_care_profile_deleted();

revoke execute on function public.save_cycle_entry(uuid, date, date), public.delete_cycle_entry(uuid),
  public.set_care_sharing(boolean, timestamptz), public.my_cycle(), public.dc_cycle_shared_now(uuid),
  public.save_purchase(uuid, text, text, text, text, text), public.delete_purchase(uuid), public.list_purchases() from public;
grant execute on function public.save_cycle_entry(uuid, date, date), public.delete_cycle_entry(uuid),
  public.set_care_sharing(boolean, timestamptz), public.my_cycle(),
  public.save_purchase(uuid, text, text, text, text, text), public.delete_purchase(uuid), public.list_purchases() to authenticated;
