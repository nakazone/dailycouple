-- Capa do casal (Naka, 21/12/2026):
-- 1) Mapa atrás do nome do casal com a cidade de cada um. Cada pessoa escolhe a sua (opcional);
--    o ponto é guardado arredondado a 0,1 grau (uns 10 km) e só o par vê.
-- 2) Enquadramento da foto de vocês: ponto de foco (0 a 1 em x e y), ajustável por qualquer um dos dois.

alter table public.profiles
  add column home_lat numeric(4,1),
  add column home_lng numeric(5,1),
  add constraint profiles_home_pair check ((home_lat is null) = (home_lng is null)),
  add constraint profiles_home_range check (home_lat is null or (home_lat between -90 and 90 and home_lng between -180 and 180));

create or replace function public.set_home_place(p_lat numeric, p_lng numeric) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
begin
  if p_lat is null or p_lng is null then
    update public.profiles set home_lat = null, home_lng = null where id = v_uid;
    return jsonb_build_object('status', 'ok', 'home', null);
  end if;
  if p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception using errcode = 'P0001', message = 'dc:invalid_place';
  end if;
  update public.profiles set home_lat = round(p_lat, 1), home_lng = round(p_lng, 1) where id = v_uid;
  return jsonb_build_object('status', 'ok', 'home', jsonb_build_object('lat', round(p_lat, 1), 'lng', round(p_lng, 1)));
end $$;
revoke execute on function public.set_home_place(numeric, numeric) from public;
grant execute on function public.set_home_place(numeric, numeric) to authenticated;

-- Conta excluída não deixa ponto para trás.
create or replace function public.dc_profile_home_cleanup() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if new.deleted_at is not null then
    new.home_lat := null;
    new.home_lng := null;
  end if;
  return new;
end $$;
create trigger profiles_home_cleanup before update of deleted_at on public.profiles
  for each row execute function public.dc_profile_home_cleanup();

alter table public.couple_spaces
  add column cover_focus_x numeric(3,2) not null default 0.5 check (cover_focus_x between 0 and 1),
  add column cover_focus_y numeric(3,2) not null default 0.5 check (cover_focus_y between 0 and 1);

-- Foto nova começa centralizada.
create or replace function public.dc_cover_focus_reset() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if new.cover_path is distinct from old.cover_path then
    new.cover_focus_x := 0.5;
    new.cover_focus_y := 0.5;
  end if;
  return new;
end $$;
create trigger couple_spaces_cover_focus_reset before update of cover_path on public.couple_spaces
  for each row execute function public.dc_cover_focus_reset();

create or replace function public.set_cover_focus(p_x numeric, p_y numeric) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  v_space uuid := public.dc_active_space_of(v_uid);
  v_x numeric := round(least(1, greatest(0, coalesce(p_x, 0.5))), 2);
  v_y numeric := round(least(1, greatest(0, coalesce(p_y, 0.5))), 2);
begin
  if v_space is null then return jsonb_build_object('status', 'bond_not_active'); end if;
  update public.couple_spaces set cover_focus_x = v_x, cover_focus_y = v_y where id = v_space;
  return jsonb_build_object('status', 'ok', 'x', v_x, 'y', v_y);
end $$;
revoke execute on function public.set_cover_focus(numeric, numeric) from public;
grant execute on function public.set_cover_focus(numeric, numeric) to authenticated;

-- my_space passa a trazer o foco da capa e o ponto da cidade do par.
create or replace function public.my_space() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  with me as (select auth.uid() as uid),
  active as (
    select s.id, s.activated_at, s.version, s.cover_path, s.cover_focus_x, s.cover_focus_y from public.couple_spaces s
    join public.space_members m on m.space_id = s.id
    where m.user_id = (select uid from me) and m.state = 'active' and s.state = 'active'),
  waiting as (
    select s.id, s.state from public.couple_spaces s
    join public.space_members m on m.space_id = s.id
    where m.user_id = (select uid from me) and m.state = 'pending')
  select case
    when exists (select 1 from active) then (
      select jsonb_build_object('status', 'active', 'space_id', a.id, 'activated_at', a.activated_at,
        'version', a.version, 'cover_path', a.cover_path,
        'cover_focus', jsonb_build_object('x', a.cover_focus_x, 'y', a.cover_focus_y),
        'partner', (select jsonb_build_object('id', p.id, 'display_name', p.display_name,
                      'time_zone', p.time_zone, 'city_label', p.city_label,
                      'awake_from', p.awake_from, 'awake_to', p.awake_to, 'avatar_path', p.avatar_path,
                      'home_lat', p.home_lat, 'home_lng', p.home_lng)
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

-- A cópia dos dados inclui a cidade no mapa da própria pessoa.
alter function public.dc_export_data(uuid) rename to dc_export_data_v5;
revoke execute on function public.dc_export_data_v5(uuid) from public;
create or replace function public.dc_export_data(p_user uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select public.dc_export_data_v5(p_user) || jsonb_build_object(
    'home_place', (select case when home_lat is null then null else jsonb_build_object('lat', home_lat, 'lng', home_lng) end
                   from public.profiles where id = p_user))
$$;
revoke execute on function public.dc_export_data(uuid) from public;
