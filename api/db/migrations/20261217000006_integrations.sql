-- Integrações externas (seção 15). Conexão é por pessoa; tokens ficam cifrados pela API e
-- nunca são lidos pelo papel do cliente. "generation" impede que um callback atrasado
-- religue uma conta desconectada (T57).

create table public.integration_connections (
  user_id uuid not null references public.profiles(id),
  provider text not null check (provider in ('trakt', 'google_calendar')),
  generation integer not null default 0,
  state text not null default 'disconnected' check (state in ('connected', 'disconnected', 'error')),
  access_enc text,
  refresh_enc text,
  expires_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, provider)
);

create table public.integration_oauth_states (
  state text primary key,
  user_id uuid not null references public.profiles(id),
  provider text not null,
  generation integer not null,
  expires_at timestamptz not null
);

-- Cópia do plano no Google Agenda de cada pessoa (não é sincronização contínua).
create table public.calendar_event_links (
  user_id uuid not null references public.profiles(id),
  plan_id uuid not null references public.plans(id),
  revision_id uuid not null,
  external_event_id text not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, plan_id)
);

alter table public.integration_connections enable row level security;
alter table public.integration_oauth_states enable row level security;
alter table public.calendar_event_links enable row level security;
revoke all on public.integration_connections, public.integration_oauth_states, public.calendar_event_links from public, authenticated;

-- Exclusão de conta apaga as conexões.
create or replace function public.dc_integrations_profile_deleted() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.deleted_at is not null and old.deleted_at is null then
    delete from public.integration_connections where user_id = new.id;
    delete from public.integration_oauth_states where user_id = new.id;
    delete from public.calendar_event_links where user_id = new.id;
  end if;
  return new;
end $$;
revoke execute on function public.dc_integrations_profile_deleted() from public, authenticated;
create trigger profiles_integrations_deleted after update of deleted_at on public.profiles
  for each row execute function public.dc_integrations_profile_deleted();

-- Séries e filmes: guarda o id do catálogo TMDB escolhido na busca.
create or replace function public.link_watch_external(p_entry_id uuid, p_external_id text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.dc_require_user();
  e public.watch_entries;
begin
  select * into e from public.watch_entries where id = p_entry_id for update;
  if e.id is null or not public.dc_is_active_member(e.space_id, v_uid) then perform public.dc_raise('not_found'); end if;
  if p_external_id !~ '^(movie|tv):[0-9]{1,10}$' then perform public.dc_raise('invalid_entry'); end if;
  if exists (select 1 from public.watch_entries where space_id = e.space_id and provider = 'tmdb'
               and media_type = e.media_type and external_id = p_external_id and id <> e.id) then
    return jsonb_build_object('status', 'duplicate_title');
  end if;
  update public.watch_entries set provider = 'tmdb', external_id = p_external_id where id = e.id;
  return jsonb_build_object('status', 'ok');
end $$;

create or replace function public.list_watch() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(public.dc_watch_json(e, auth.uid()) || jsonb_build_object('external_id', e.external_id)
           order by (e.state in ('done', 'dropped')), e.created_at desc), '[]'::jsonb)
  from public.watch_entries e where e.space_id = public.dc_active_space_of(auth.uid())
$$;

revoke execute on function public.link_watch_external(uuid, text) from public;
grant execute on function public.link_watch_external(uuid, text) to authenticated;
