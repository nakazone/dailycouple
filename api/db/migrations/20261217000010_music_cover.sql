-- Capa da música na dedicatória (só imagens do CDN do Spotify, vindas da busca).
alter table public.music_shares add column image_url text check (image_url is null or image_url ~ '^https://i\.scdn\.co/image/[A-Za-z0-9]{1,64}$');
drop function public.share_music(uuid, text, text, text, uuid);

create or replace function public.share_music(p_id uuid, p_url text, p_title text, p_dedication text, p_plan_id uuid default null, p_image text default null)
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
  if p_image is not null and p_image !~ '^https://i\.scdn\.co/image/[A-Za-z0-9]{1,64}$' then perform public.dc_raise('invalid_url'); end if;
  if p_plan_id is not null and not exists (select 1 from public.plans where id = p_plan_id and space_id = v_space) then
    perform public.dc_raise('not_found');
  end if;
  insert into public.music_shares(id, space_id, author_id, url, provider, title, dedication, plan_id, image_url)
  values (p_id, v_space, v_uid, v_url, public.dc_music_provider(v_url), v_title, v_ded, p_plan_id, p_image)
  on conflict (id) do nothing;
  if not found and not exists (select 1 from public.music_shares where id = p_id and author_id = v_uid) then
    perform public.dc_raise('id_conflict');
  end if;
  return jsonb_build_object('status', 'ok');
end $$;


create or replace function public.list_music() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'mine', m.author_id = auth.uid(), 'url', m.url,
           'provider', m.provider, 'title', m.title, 'dedication', m.dedication, 'plan_id', m.plan_id,
           'created_at', m.created_at, 'image', m.image_url) order by m.created_at desc, m.id), '[]'::jsonb)
  from public.music_shares m
  where m.space_id = public.dc_active_space_of(auth.uid()) and m.deleted_at is null
$$;


revoke execute on function public.share_music(uuid, text, text, text, uuid, text) from public;
grant execute on function public.share_music(uuid, text, text, text, uuid, text) to authenticated;

-- Ao apagar a dedicatória, a capa sai junto.
create or replace function public.dc_music_clear_cover() returns trigger
language plpgsql as $$
begin
  if new.deleted_at is not null then new.image_url := null; end if;
  return new;
end $$;
create trigger music_shares_clear_cover before update of deleted_at on public.music_shares
  for each row execute function public.dc_music_clear_cover();
revoke execute on function public.dc_music_clear_cover() from public, authenticated;
