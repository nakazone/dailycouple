-- Spotify com conta da pessoa: "ouvindo agora" (só quando a própria pessoa liga) e a
-- playlist do casal, que recebe as músicas dedicadas. Tokens seguem cifrados pela API.
alter table public.integration_connections drop constraint integration_connections_provider_check;
alter table public.integration_connections add constraint integration_connections_provider_check
  check (provider in ('trakt', 'google_calendar', 'spotify'));

create table public.spotify_prefs (
  user_id uuid primary key references public.profiles(id),
  share_now_playing boolean not null default false,
  updated_at timestamptz not null default now()
);

create table public.couple_playlists (
  space_id uuid primary key references public.couple_spaces(id),
  owner_id uuid not null references public.profiles(id),
  playlist_id text not null,
  url text not null,
  created_at timestamptz not null default now()
);

create table public.couple_playlist_items (
  space_id uuid not null references public.couple_spaces(id),
  track_id text not null check (track_id ~ '^[A-Za-z0-9]{22}$'),
  added_at timestamptz not null default now(),
  primary key (space_id, track_id)
);

alter table public.spotify_prefs enable row level security;
alter table public.couple_playlists enable row level security;
alter table public.couple_playlist_items enable row level security;
revoke all on public.spotify_prefs, public.couple_playlists, public.couple_playlist_items from public, authenticated;

-- Exclusão de conta: some a preferência; a playlist do casal deixa de ser usada se o dono sair.
create or replace function public.dc_spotify_profile_deleted() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.deleted_at is not null and old.deleted_at is null then
    delete from public.spotify_prefs where user_id = new.id;
    delete from public.couple_playlist_items i using public.couple_playlists p where p.space_id = i.space_id and p.owner_id = new.id;
    delete from public.couple_playlists where owner_id = new.id;
  end if;
  return new;
end $$;
revoke execute on function public.dc_spotify_profile_deleted() from public, authenticated;
create trigger dc_spotify_profile_deleted after update of deleted_at on public.profiles
  for each row execute function public.dc_spotify_profile_deleted();
