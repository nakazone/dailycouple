-- Base da plataforma (Railway Postgres).
-- Os usuários nunca falam direto com o banco: a API autentica a sessão (Better Auth) e, em
-- cada transação, roda como o papel "authenticated" com o id da pessoa em
-- request.user_id. As funções security definer e a RLS usam auth.uid() para ler esse id.

create extension if not exists pgcrypto;

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin;
  end if;
end $$;

-- O usuário de conexão da API precisa poder assumir o papel.
do $$ begin
  execute format('grant authenticated to %I', current_user);
end $$;

create schema if not exists auth;

create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.user_id', true), '')::uuid
$$;

grant usage on schema auth, public to authenticated;
grant execute on function auth.uid() to authenticated;
