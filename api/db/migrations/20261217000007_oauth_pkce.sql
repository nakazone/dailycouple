-- PKCE (RFC 7636): o verificador fica no servidor junto do state e é usado uma vez na troca do código.
-- Permite apps sem client secret (Trakt emite apps só com PKCE).
alter table public.integration_oauth_states add column code_verifier text;
