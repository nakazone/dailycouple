-- Onda 1 do plano de benchmarks (19/12/2026):
-- 1) Foto de capa do casal no topo do Hoje (Between, Couple Joy). Qualquer um dos dois escolhe;
--    só os membros ativos do vínculo leem a foto.
-- 2) Conversa curta depois da revelação da pergunta do dia (Paired, Agapé, Couple Joy).
--    Só aparece quando os dois responderam; o aviso é genérico.

alter table public.couple_spaces add column cover_path text;

-- Define (ou remove, com null) a capa do vínculo ativo. A capa antiga deixa de ser legível.
create or replace function public.set_cover(p_media_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  v_space uuid := public.dc_active_space_of(v_uid);
  v public.media_assets;
  v_old text;
begin
  if v_space is null then return jsonb_build_object('status', 'bond_not_active'); end if;
  select cover_path into v_old from public.couple_spaces where id = v_space for update;
  if p_media_id is not null then
    select * into v from public.media_assets where id = p_media_id for update;
    if v.id is null or v.owner_id <> v_uid then
      raise exception using errcode = 'P0001', message = 'dc:not_found';
    end if;
    if v.object_path = v_old then
      return jsonb_build_object('status', 'ok', 'cover_path', v_old);
    end if;
    if v.state <> 'uploaded' or v.moment_id is not null or v.space_id <> v_space then
      return jsonb_build_object('status', 'media_not_ready');
    end if;
    update public.media_assets set state = 'attached' where id = v.id;
  end if;
  if v_old is not null then
    update public.media_assets set state = 'deleted' where object_path = v_old and space_id = v_space and moment_id is null;
  end if;
  update public.couple_spaces set cover_path = v.object_path where id = v_space;
  return jsonb_build_object('status', 'ok', 'cover_path', v.object_path);
end $$;
revoke execute on function public.set_cover(uuid) from public;
grant execute on function public.set_cover(uuid) to authenticated;

-- Leitura: momento publicado, foto de perfil atual ou capa atual do vínculo ativo.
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
      or exists (select 1 from public.media_assets a
                 join public.couple_spaces s on s.id = a.space_id and s.cover_path = a.object_path
                 where a.object_path = p_name and a.state = 'attached' and s.state = 'active'
                   and public.dc_is_active_member(s.id, auth.uid()))
$$;

-- my_space passa a trazer a capa.
create or replace function public.my_space() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  with me as (select auth.uid() as uid),
  active as (
    select s.id, s.activated_at, s.version, s.cover_path from public.couple_spaces s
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

-- ---------------------------------------------------------------------------
-- Conversa depois da pergunta do dia.
-- ---------------------------------------------------------------------------
create table public.question_replies (
  id uuid primary key,                   -- gerado pelo app (idempotência)
  space_id uuid not null references public.couple_spaces(id),
  day date not null,
  user_id uuid not null references public.profiles(id),
  body text not null check (char_length(body) between 1 and 300),
  created_at timestamptz not null default now()
);
create index question_replies_day on public.question_replies(space_id, day, created_at);
alter table public.question_replies enable row level security;
revoke all on public.question_replies from public, authenticated;

create or replace function public.dc_question_json(p_space uuid, p_day date, p_uid uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  with q as (select * from public.daily_questions
             where id = coalesce((select question_id from public.question_answers where space_id = p_space and day = p_day limit 1),
                                 public.dc_question_for(p_space, p_day))),
  mine as (select body, created_at from public.question_answers where space_id = p_space and day = p_day and user_id = p_uid),
  other as (select body, created_at from public.question_answers where space_id = p_space and day = p_day and user_id <> p_uid)
  select jsonb_build_object('day', p_day, 'question_id', q.id, 'text_pt', q.text_pt, 'text_en', q.text_en,
    'mine', (select jsonb_build_object('body', body, 'at', created_at) from mine),
    'partner_answered', exists (select 1 from other),
    'partner', case when exists (select 1 from mine) then (select jsonb_build_object('body', body, 'at', created_at) from other) end,
    'replies', case when exists (select 1 from mine) and exists (select 1 from other) then
      coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'mine', r.user_id = p_uid, 'body', r.body, 'at', r.created_at)
                                 order by r.created_at)
                from public.question_replies r where r.space_id = p_space and r.day = p_day), '[]'::jsonb)
      else '[]'::jsonb end)
  from q
$$;

-- Responde à resposta do par. Só depois que os dois responderam; até 30 mensagens por pessoa e dia.
create or replace function public.reply_question(p_id uuid, p_day date, p_body text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  v_space uuid := public.dc_active_space_of(v_uid);
  v_body text := public.dc_clean_text(coalesce(p_body, ''));
  v_recent boolean;
begin
  if v_space is null then return jsonb_build_object('status', 'bond_not_active'); end if;
  if exists (select 1 from public.question_replies where id = p_id) then
    if exists (select 1 from public.question_replies where id = p_id and user_id = v_uid) then
      return jsonb_build_object('status', 'ok', 'question', public.dc_question_json(v_space, p_day, v_uid));
    end if;
    perform public.dc_raise('id_conflict');
  end if;
  if (select count(*) from public.question_answers where space_id = v_space and day = p_day) < 2 then
    return jsonb_build_object('status', 'not_revealed');
  end if;
  if char_length(v_body) = 0 then raise exception using errcode = 'P0001', message = 'dc:empty_answer'; end if;
  if char_length(v_body) > 300 then raise exception using errcode = 'P0001', message = 'dc:text_too_long'; end if;
  if (select count(*) from public.question_replies where space_id = v_space and day = p_day and user_id = v_uid) >= 30 then
    return jsonb_build_object('status', 'limit');
  end if;
  v_recent := exists (select 1 from public.question_replies where space_id = v_space and user_id = v_uid
                        and created_at > now() - interval '10 minutes');
  insert into public.question_replies(id, space_id, day, user_id, body) values (p_id, v_space, p_day, v_uid, v_body);
  -- Um aviso por conversa a cada 10 minutos, para não virar enxurrada.
  if not v_recent then
    perform public.dc_enqueue_notification(public.dc_other_member(v_space, v_uid), v_space, 'question',
      p_id, null, now(), now() + interval '24 hours');
  end if;
  return jsonb_build_object('status', 'ok', 'question', public.dc_question_json(v_space, p_day, v_uid));
end $$;
revoke execute on function public.reply_question(uuid, date, text) from public;
grant execute on function public.reply_question(uuid, date, text) to authenticated;

-- Uma pergunta de um dia específico (para abrir a conversa a partir do histórico).
create or replace function public.question_of_day(p_day date) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  v_space uuid := public.dc_active_space_of(v_uid);
begin
  if v_space is null or p_day is null then return null; end if;
  if p_day > public.dc_question_day(v_space) then return null; end if;
  return public.dc_question_json(v_space, p_day, v_uid);
end $$;
revoke execute on function public.question_of_day(date) from public;
grant execute on function public.question_of_day(date) to authenticated;

-- Conta excluída: as mensagens da conversa saem junto.
create or replace function public.dc_question_replies_profile_deleted() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.deleted_at is not null and old.deleted_at is null then
    delete from public.question_replies where user_id = new.id;
  end if;
  return new;
end $$;
revoke execute on function public.dc_question_replies_profile_deleted() from public, authenticated;
create trigger dc_question_replies_profile_deleted after update of deleted_at on public.profiles
  for each row execute function public.dc_question_replies_profile_deleted();
