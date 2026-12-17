-- Passagem do dia (seção 14): um momento escrito agora e entregue no horário escolhido,
-- normalmente o horário local do par. Até a entrega fica só com o autor; na entrega vira um
-- momento comum (mesmo mural, reações, memórias e aviso). Entrega revalida conta e vínculo.

create table public.scheduled_moments (
  id uuid primary key,                       -- vira o id do momento na entrega
  author_id uuid not null references public.profiles(id),
  space_id uuid not null references public.couple_spaces(id),
  body text not null check (char_length(body) between 1 and 2000),
  deliver_at timestamptz not null,
  state text not null default 'scheduled' check (state in ('scheduled', 'delivered', 'cancelled')),
  created_at timestamptz not null default now(),
  delivered_at timestamptz
);
create index scheduled_moments_due on public.scheduled_moments(deliver_at) where state = 'scheduled';
alter table public.scheduled_moments enable row level security;

create or replace function public.dc_deliver_scheduled_moments() returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare s public.scheduled_moments; n integer := 0;
begin
  for s in select * from public.scheduled_moments where state = 'scheduled' and deliver_at <= now()
           order by deliver_at for update skip locked loop
    if public.dc_is_active_member(s.space_id, s.author_id)
       and public.dc_is_active_member(s.space_id, public.dc_other_member(s.space_id, s.author_id))
       and not exists (select 1 from public.moments where id = s.id) then
      insert into public.moments(id, author_id, space_id, body, content_hash)
      values (s.id, s.author_id, s.space_id, s.body,
              public.dc_hash(s.space_id::text || '|' || s.body || '|'));
      update public.scheduled_moments set state = 'delivered', delivered_at = now() where id = s.id;
      n := n + 1;
    else
      update public.scheduled_moments set state = 'cancelled' where id = s.id;
    end if;
  end loop;
  return n;
end $$;

create or replace function public.schedule_moment(p_id uuid, p_body text, p_deliver_at timestamptz) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  v_space uuid := public.dc_active_space_of(v_uid);
  v_body text := nullif(public.dc_clean_text(coalesce(p_body, '')), '');
  s public.scheduled_moments;
begin
  select * into s from public.scheduled_moments where id = p_id;
  if s.id is not null then
    if s.author_id <> v_uid then perform public.dc_raise('id_conflict'); end if;
    return jsonb_build_object('status', 'ok', 'duplicate', true);
  end if;
  if v_space is null then return jsonb_build_object('status', 'bond_not_active'); end if;
  if v_body is null then perform public.dc_raise('empty_moment'); end if;
  if char_length(v_body) > 2000 then perform public.dc_raise('text_too_long'); end if;
  if p_deliver_at is null or p_deliver_at < now() - interval '1 minute' then perform public.dc_raise('in_past'); end if;
  if p_deliver_at > now() + interval '7 days' then perform public.dc_raise('too_far'); end if;
  if exists (select 1 from public.moments where id = p_id) then perform public.dc_raise('id_conflict'); end if;
  insert into public.scheduled_moments(id, author_id, space_id, body, deliver_at) values (p_id, v_uid, v_space, v_body, p_deliver_at);
  perform public.dc_deliver_scheduled_moments();
  return jsonb_build_object('status', 'ok');
end $$;

create or replace function public.cancel_scheduled_moment(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update public.scheduled_moments set state = 'cancelled', body = '-'
   where id = p_id and author_id = public.dc_require_user() and state = 'scheduled';
  return jsonb_build_object('status', case when found then 'ok' else 'not_cancellable' end);
end $$;

-- Só o autor vê o que está agendado. O par não recebe contagem nem prévia.
create or replace function public.list_scheduled_moments() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := public.dc_require_user();
begin
  perform public.dc_deliver_scheduled_moments();
  return coalesce((select jsonb_agg(jsonb_build_object('id', id, 'body', body, 'deliver_at', deliver_at) order by deliver_at)
                     from public.scheduled_moments
                    where author_id = v_uid and state = 'scheduled'
                      and space_id = public.dc_active_space_of(v_uid)), '[]'::jsonb);
end $$;

-- Exportação inclui os agendados ainda não entregues (os entregues já são momentos).
alter function public.dc_export_data(uuid) rename to dc_export_data_v3;
revoke execute on function public.dc_export_data_v3(uuid) from public;
create or replace function public.dc_export_data(p_user uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select public.dc_export_data_v3(p_user) || jsonb_build_object(
    'scheduled_moments', coalesce((select jsonb_agg(jsonb_build_object('body', body, 'deliver_at', deliver_at))
       from public.scheduled_moments where author_id = p_user and state = 'scheduled'), '[]'::jsonb))
$$;

revoke execute on function public.dc_deliver_scheduled_moments() from public;
revoke execute on function public.dc_export_data(uuid) from public;
revoke execute on function public.schedule_moment(uuid, text, timestamptz) from public;
revoke execute on function public.cancel_scheduled_moment(uuid) from public;
revoke execute on function public.list_scheduled_moments() from public;
grant execute on function public.schedule_moment(uuid, text, timestamptz), public.cancel_scheduled_moment(uuid),
  public.list_scheduled_moments() to authenticated;
