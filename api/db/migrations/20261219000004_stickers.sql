-- Figurinhas da marca no bilhete: um toque manda só a figurinha, ou ela vai junto do desenho.
-- Lista fechada (a arte e o texto ficam no app, nos dois idiomas).
alter table public.doodles add column sticker text
  check (sticker is null or sticker in ('bom_dia', 'boa_noite', 'saudade', 'te_amo', 'falta_pouco', 'chegou', 'orgulho', 'abraco'));

create or replace function public.dc_doodle_json(d public.doodles, p_uid uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select case when d.id is null then null else jsonb_build_object(
    'id', d.id, 'mine', d.from_id = p_uid, 'strokes', d.strokes, 'caption', d.caption, 'sticker', d.sticker, 'created_at', d.created_at) end
$$;
revoke execute on function public.dc_doodle_json(public.doodles, uuid) from public, authenticated;

drop function public.send_doodle(uuid, jsonb, text);
create function public.send_doodle(p_id uuid, p_strokes jsonb, p_caption text default null, p_sticker text default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  v_space uuid := public.dc_active_space_of(v_uid);
  v_caption text := nullif(btrim(coalesce(p_caption, '')), '');
  v_strokes jsonb := coalesce(p_strokes, '[]'::jsonb);
begin
  if v_space is null then return jsonb_build_object('status', 'bond_not_active'); end if;
  if exists (select 1 from public.doodles where id = p_id) then
    if exists (select 1 from public.doodles where id = p_id and from_id = v_uid) then return jsonb_build_object('status', 'ok'); end if;
    perform public.dc_raise('id_conflict');
  end if;
  if p_sticker is not null and p_sticker not in ('bom_dia', 'boa_noite', 'saudade', 'te_amo', 'falta_pouco', 'chegou', 'orgulho', 'abraco') then
    perform public.dc_raise('invalid_doodle');
  end if;
  -- Sem figurinha, precisa de ao menos um traço; com figurinha, o desenho é opcional.
  if not (public.dc_valid_strokes(v_strokes) or (p_sticker is not null and v_strokes = '[]'::jsonb)) then
    perform public.dc_raise('invalid_doodle');
  end if;
  if v_caption is not null and char_length(v_caption) > 80 then perform public.dc_raise('text_too_long'); end if;
  if exists (select 1 from public.doodles where space_id = v_space and from_id = v_uid and created_at > now() - interval '2 minutes') then
    return jsonb_build_object('status', 'too_soon');
  end if;
  if (select count(*) from public.doodles where space_id = v_space and from_id = v_uid and created_at > now() - interval '1 day') >= 20 then
    return jsonb_build_object('status', 'rate_limited');
  end if;
  delete from public.doodles where space_id = v_space and created_at < now() - interval '30 days';
  insert into public.doodles(id, space_id, from_id, strokes, caption, sticker) values (p_id, v_space, v_uid, v_strokes, v_caption, p_sticker);
  perform public.dc_enqueue_notification(public.dc_other_member(v_space, v_uid), v_space, 'doodle', p_id, null, now(), now() + interval '12 hours');
  return jsonb_build_object('status', 'ok');
end $$;
revoke execute on function public.send_doodle(uuid, jsonb, text, text) from public;
grant execute on function public.send_doodle(uuid, jsonb, text, text) to authenticated;
