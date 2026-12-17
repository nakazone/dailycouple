-- Foto de perfil (referências de 17/12/2026; decisão de Naka: foto de perfil + fotos de vocês).
-- Usa o mesmo fluxo de fotos dos momentos (register_media -> upload -> complete) e o mesmo
-- bucket privado. Só a própria pessoa e o par do vínculo ativo podem ler a foto.

alter table public.profiles add column avatar_path text;

-- Define (ou remove, com null) a foto de perfil. A foto antiga deixa de ser legível.
create or replace function public.set_avatar(p_media_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  v public.media_assets;
  v_old text;
begin
  select avatar_path into v_old from public.profiles where id = v_uid and deleted_at is null;
  if not found then raise exception using errcode = 'P0001', message = 'dc:profile_required'; end if;
  if p_media_id is not null then
    select * into v from public.media_assets where id = p_media_id for update;
    if v.id is null or v.owner_id <> v_uid then
      raise exception using errcode = 'P0001', message = 'dc:not_found';
    end if;
    if v.object_path = v_old then
      return jsonb_build_object('status', 'ok', 'avatar_path', v_old);
    end if;
    if v.state <> 'uploaded' or v.moment_id is not null then
      return jsonb_build_object('status', 'media_not_ready');
    end if;
    update public.media_assets set state = 'attached' where id = v.id;
  end if;
  if v_old is not null then
    update public.media_assets set state = 'deleted' where object_path = v_old and owner_id = v_uid and moment_id is null;
  end if;
  update public.profiles set avatar_path = v.object_path, updated_at = now() where id = v_uid;
  return jsonb_build_object('status', 'ok', 'avatar_path', v.object_path);
end $$;
revoke execute on function public.set_avatar(uuid) from public;
grant execute on function public.set_avatar(uuid) to authenticated;

-- Leitura: foto de momento publicado (como antes) ou foto de perfil atual de um perfil ativo.
create or replace function public.dc_can_read_object(p_name text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.media_assets a
                 join public.moments m on m.id = a.moment_id
                 where a.object_path = p_name and a.state = 'attached' and m.state = 'published'
                   and (a.owner_id = auth.uid() or public.dc_is_active_member(a.space_id, auth.uid())))
      or exists (select 1 from public.media_assets a
                 join public.profiles p on p.id = a.owner_id and p.avatar_path = a.object_path
                 where a.object_path = p_name and a.state = 'attached' and p.deleted_at is null
                   and (a.owner_id = auth.uid() or public.dc_partner_of(auth.uid()) = a.owner_id))
$$;

-- O app mostra a foto do par no topo e nos momentos.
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
                      'awake_from', p.awake_from, 'awake_to', p.awake_to, 'avatar_path', p.avatar_path)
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
