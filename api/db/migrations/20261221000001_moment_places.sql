-- Mapa dos momentos (21/12/2026, ideia do Naka): cada momento pode ter um lugar, sempre por
-- escolha de quem publicou (local da foto, posição atual ou um ponto no mapa). O app nunca
-- lê nem envia a localização sozinho; a foto continua sem metadados. Guardamos só o ponto
-- arredondado (3 casas, ~100 m) e um nome opcional. Só os membros ativos do vínculo veem.

create table public.moment_places (
  moment_id uuid primary key references public.moments(id) on delete cascade,
  lat numeric(7, 3) not null check (lat between -90 and 90),
  lng numeric(8, 3) not null check (lng between -180 and 180),
  label text check (label is null or char_length(label) between 1 and 60),
  set_by uuid not null references public.profiles(id),
  updated_at timestamptz not null default now()
);
alter table public.moment_places enable row level security;

-- Define (ou remove, com p_lat nulo) o lugar de um momento. Só quem publicou.
create or replace function public.set_moment_place(p_moment_id uuid, p_lat double precision, p_lng double precision, p_label text default null)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  v public.moments;
  v_label text := nullif(btrim(coalesce(p_label, '')), '');
begin
  select * into v from public.moments where id = p_moment_id;
  if v.id is null or v.state <> 'published' or v.author_id <> v_uid
     or v.space_id is distinct from public.dc_active_space_of(v_uid) then
    raise exception using errcode = 'P0001', message = 'dc:not_found';
  end if;
  if p_lat is null or p_lng is null then
    delete from public.moment_places where moment_id = v.id;
    update public.moments set change_seq = nextval('public.dc_change_seq') where id = v.id;
    return jsonb_build_object('status', 'ok', 'place', null);
  end if;
  if p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception using errcode = 'P0001', message = 'dc:invalid_place';
  end if;
  if v_label is not null and char_length(v_label) > 60 then
    raise exception using errcode = 'P0001', message = 'dc:invalid_place';
  end if;
  insert into public.moment_places (moment_id, lat, lng, label, set_by)
  values (v.id, round(p_lat::numeric, 3), round(p_lng::numeric, 3), v_label, v_uid)
  on conflict (moment_id) do update set lat = excluded.lat, lng = excluded.lng, label = excluded.label, set_by = excluded.set_by, updated_at = now();
  update public.moments set change_seq = nextval('public.dc_change_seq') where id = v.id;
  return jsonb_build_object('status', 'ok', 'place',
    (select jsonb_build_object('lat', lat, 'lng', lng, 'label', label) from public.moment_places where moment_id = v.id));
end $$;
revoke execute on function public.set_moment_place(uuid, double precision, double precision, text) from public;
grant execute on function public.set_moment_place(uuid, double precision, double precision, text) to authenticated;

-- Lugar de um momento do vínculo ativo (ou null).
create or replace function public.moment_place(p_moment_id uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('lat', p.lat, 'lng', p.lng, 'label', p.label)
  from public.moment_places p join public.moments m on m.id = p.moment_id
  where p.moment_id = p_moment_id and m.state = 'published'
    and m.space_id = public.dc_active_space_of(auth.uid())
$$;
revoke execute on function public.moment_place(uuid) from public;
grant execute on function public.moment_place(uuid) to authenticated;

-- Todos os momentos com lugar, para o mapa (mais recentes primeiro).
create or replace function public.moment_places_map(p_limit int default 300)
returns table (id uuid, author_id uuid, body text, media_path text, published_at timestamptz, lat numeric, lng numeric, label text)
language sql stable security definer set search_path = public, pg_temp as $$
  select m.id, m.author_id, m.body, a.object_path, m.published_at, p.lat, p.lng, p.label
  from public.moment_places p
  join public.moments m on m.id = p.moment_id
  left join public.media_assets a on a.id = m.media_id and a.state = 'attached'
  where m.space_id = public.dc_active_space_of(auth.uid()) and m.state = 'published'
  order by m.published_seq desc
  limit least(greatest(coalesce(p_limit, 300), 1), 500)
$$;
revoke execute on function public.moment_places_map(int) from public;
grant execute on function public.moment_places_map(int) to authenticated;

-- Momento apagado leva o lugar junto.
create or replace function public.dc_moment_place_cleanup() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.state = 'deleted' then delete from public.moment_places where moment_id = new.id; end if;
  return new;
end $$;
create trigger moments_place_cleanup after update of state on public.moments
  for each row when (new.state = 'deleted') execute function public.dc_moment_place_cleanup();

-- A cópia dos dados inclui os lugares dos momentos da própria pessoa.
alter function public.dc_export_data(uuid) rename to dc_export_data_v4;
revoke execute on function public.dc_export_data_v4(uuid) from public;
create or replace function public.dc_export_data(p_user uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select public.dc_export_data_v4(p_user) || jsonb_build_object(
    'moment_places', coalesce((select jsonb_agg(jsonb_build_object('moment_id', p.moment_id, 'lat', p.lat, 'lng', p.lng, 'label', p.label))
       from public.moment_places p join public.moments m on m.id = p.moment_id
       where m.author_id = p_user and m.state = 'published'), '[]'::jsonb))
$$;
revoke execute on function public.dc_export_data(uuid) from public;
