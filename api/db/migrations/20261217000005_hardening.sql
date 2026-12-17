-- T63: funções internas não ficam executáveis pelo papel "authenticated". Ficam só as que as
-- políticas de RLS usam (dc_is_active_member, dc_partner_of) e as de mídia já concedidas.
revoke execute on function public.dc_https_ok(text) from public, authenticated;
revoke execute on function public.dc_local_today(text) from public, authenticated;
revoke execute on function public.dc_music_provider(text) from public, authenticated;
revoke execute on function public.dc_raise(text) from public, authenticated;
revoke execute on function public.dc_unit_key(integer, integer) from public, authenticated;
revoke execute on function public.dc_export_json(public.export_jobs) from public, authenticated;
revoke execute on function public.dc_active_space_of(uuid) from public, authenticated;
