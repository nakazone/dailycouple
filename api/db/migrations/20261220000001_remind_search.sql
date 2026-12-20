-- Restos dos benchmarks: lembrar o par da pergunta do dia e busca em Momentos.

-- Lembrete da pergunta: só quem já respondeu, só se o par ainda não respondeu, uma vez por dia.
create table public.question_reminders (
  space_id uuid not null references public.couple_spaces(id),
  day date not null,
  from_id uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  primary key (space_id, day, from_id)
);
alter table public.question_reminders enable row level security;
revoke all on public.question_reminders from public, authenticated;

create or replace function public.remind_question(p_day date) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  v_space uuid := public.dc_active_space_of(v_uid);
  v_other uuid;
  v_day date;
begin
  if v_space is null then return jsonb_build_object('status', 'bond_not_active'); end if;
  v_day := public.dc_question_day(v_space);
  if p_day is null or p_day not in (v_day, v_day - 1) then return jsonb_build_object('status', 'day_closed'); end if;
  v_other := public.dc_other_member(v_space, v_uid);
  if not exists (select 1 from public.question_answers where space_id = v_space and day = p_day and user_id = v_uid) then
    return jsonb_build_object('status', 'answer_first');
  end if;
  if exists (select 1 from public.question_answers where space_id = v_space and day = p_day and user_id = v_other) then
    return jsonb_build_object('status', 'already_answered');
  end if;
  insert into public.question_reminders(space_id, day, from_id) values (v_space, p_day, v_uid)
  on conflict do nothing;
  if not found then return jsonb_build_object('status', 'already_reminded'); end if;
  perform public.dc_enqueue_notification(v_other, v_space, 'question',
    md5(v_space::text || p_day::text || v_uid::text || 'remind')::uuid, null, now(), now() + interval '12 hours');
  return jsonb_build_object('status', 'ok');
end $$;
revoke execute on function public.remind_question(date) from public;
grant execute on function public.remind_question(date) to authenticated;

-- O JSON da pergunta diz se eu já lembrei o par hoje.
create or replace function public.question_reminded(p_day date) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.question_reminders
                  where space_id = public.dc_active_space_of(auth.uid()) and day = p_day and from_id = auth.uid())
$$;
revoke execute on function public.question_reminded(date) from public;
grant execute on function public.question_reminded(date) to authenticated;

-- Busca sem acento e sem diferença de maiúsculas.
create or replace function public.dc_fold(p text) returns text
language sql immutable set search_path = public, pg_temp as $$
  select translate(lower(coalesce(p, '')),
    'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn')
$$;

create or replace function public.search_moments(p_query text, p_limit int default 30)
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
    and char_length(btrim(coalesce(p_query, ''))) between 2 and 80
    and strpos(public.dc_fold(m.body), public.dc_fold(btrim(p_query))) > 0
  order by m.published_seq desc
  limit least(greatest(coalesce(p_limit, 30), 1), 50)
$$;
revoke execute on function public.search_moments(text, int) from public;
grant execute on function public.search_moments(text, int) to authenticated;

-- Foto da última vez juntos: a foto mais recente publicada durante o último reencontro já
-- passado (do dia do encontro até 7 dias depois). Sem reencontro com foto, devolve null.
create or replace function public.last_together_photo() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  with s as (select public.dc_active_space_of(auth.uid()) as id),
  v as (
    select coalesce(r.starts_at, (r.local_date::timestamp at time zone coalesce(r.ref_zone, 'UTC'))) as t0
    from public.plans p join public.plan_revisions r on r.id = p.confirmed_revision_id, s
    where p.space_id = s.id and p.state = 'confirmed' and r.kind = 'in_person'
      and coalesce(r.starts_at, (r.local_date::timestamp at time zone coalesce(r.ref_zone, 'UTC'))) < now()
    order by 1 desc limit 1
  )
  select (select jsonb_build_object('media_path', a.object_path, 'published_at', m.published_at, 'moment_id', m.id)
            from public.moments m
            join public.media_assets a on a.id = m.media_id and a.state = 'attached', v, s
           where m.space_id = s.id and m.state = 'published'
             and m.published_at >= v.t0 - interval '12 hours' and m.published_at < v.t0 + interval '7 days'
           order by m.published_at desc limit 1)
$$;
revoke execute on function public.last_together_photo() from public;
grant execute on function public.last_together_photo() to authenticated;

-- Reação com figurinha (benchmark visual 7): a reação continua sem contagem; a figurinha é opcional.
alter table public.reactions add column sticker text
  check (sticker is null or sticker in ('bom_dia', 'boa_noite', 'saudade', 'te_amo', 'falta_pouco', 'chegou', 'orgulho', 'abraco'));

create or replace function public.set_reaction_sticker(p_moment_id uuid, p_sticker text) returns jsonb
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
  if v_m.author_id = v_uid then raise exception using errcode = 'P0001', message = 'dc:own_moment'; end if;
  if p_sticker is not null and p_sticker not in ('bom_dia', 'boa_noite', 'saudade', 'te_amo', 'falta_pouco', 'chegou', 'orgulho', 'abraco') then
    raise exception using errcode = 'P0001', message = 'dc:invalid_sticker';
  end if;
  insert into public.reactions(moment_id, user_id, active, sticker) values (p_moment_id, v_uid, true, p_sticker)
  on conflict (moment_id, user_id) do update
    set active = true, sticker = excluded.sticker, version = public.reactions.version + 1, updated_at = now(),
        change_seq = nextval('public.dc_change_seq')
  returning * into v_r;
  return jsonb_build_object('status', 'ok', 'active', v_r.active, 'version', v_r.version, 'sticker', v_r.sticker);
end $$;
revoke execute on function public.set_reaction_sticker(uuid, text) from public;
grant execute on function public.set_reaction_sticker(uuid, text) to authenticated;

-- Figurinhas ativas no momento: a minha e a do par.
create or replace function public.moment_stickers(p_moment_id uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'mine', (select r.sticker from public.reactions r where r.moment_id = m.id and r.user_id = auth.uid() and r.active),
    'partner', (select r.sticker from public.reactions r where r.moment_id = m.id and r.user_id <> auth.uid() and r.active))
  from public.moments m
  where m.id = p_moment_id and m.state = 'published' and public.dc_is_active_member(m.space_id, auth.uid())
$$;
revoke execute on function public.moment_stickers(uuid) from public;
grant execute on function public.moment_stickers(uuid) to authenticated;
