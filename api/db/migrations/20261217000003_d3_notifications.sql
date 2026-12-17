-- Avisos das categorias novas (action, gift, letter): preferências e revalidação do objeto antes do envio.

create or replace function public.dc_claim_notifications(p_limit integer default 50)
returns table(intent_id bigint, recipient_id uuid, category text, locale text, object_id uuid, starts_at timestamptz)
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  i public.notification_intents;
  p public.profiles;
  pl public.plans;
  rv public.plan_revisions;
  v_local timestamp;
  v_minute integer;
  v_ok boolean;
  v_pref boolean;
begin
  for i in
    select * from public.notification_intents n
     where n.state = 'pending' and n.due_at <= now()
     order by n.due_at limit p_limit for update skip locked
  loop
    select * into p from public.profiles where id = i.recipient_id;
    if p.deleted_at is not null or not public.dc_is_active_member(i.space_id, i.recipient_id) then
      update public.notification_intents set state = 'cancelled', finished_at = now() where id = i.id; continue;
    end if;
    if i.expires_at <= now() then
      update public.notification_intents set state = 'expired', finished_at = now() where id = i.id; continue;
    end if;
    v_pref := case when i.category in ('moment', 'status', 'question', 'gift', 'letter') then p.notify_moments
                   when i.category = 'plan_reminder' then p.notify_reminders
                   else p.notify_plans end;
    if not v_pref then
      update public.notification_intents set state = 'skipped', finished_at = now() where id = i.id; continue;
    end if;
    -- O objeto ainda está no estado que motivou o aviso?
    v_ok := true;
    rv := null;
    if i.category = 'moment' then
      v_ok := exists (select 1 from public.moments where id = i.object_id and state = 'published');
    elsif i.category = 'status' then
      -- Só o status mais recente vale; um status trocado ou vencido não avisa.
      v_ok := exists (select 1 from public.member_status where set_id = i.object_id and expires_at > now());
    elsif i.category = 'question' then
      v_ok := true;
    elsif i.category = 'action' then
      -- Tarefa, ritual ou desafio ainda proposto ou ativo.
      v_ok := exists (select 1 from public.actions where id = i.object_id and state in ('proposed', 'active'))
           or exists (select 1 from public.challenges where id = i.object_id and state in ('proposed', 'active'));
    elsif i.category = 'gift' then
      v_ok := exists (select 1 from public.gift_reveals where id = i.object_id);
    elsif i.category = 'letter' then
      v_ok := exists (select 1 from public.letters where id = i.object_id and state = 'delivered');
    else
      select * into pl from public.plans where id = i.object_id;
      if i.category = 'plan_proposed' then
        v_ok := pl.state <> 'cancelled' and pl.pending_revision_id = i.revision_id;
      elsif i.category = 'plan_confirmed' then
        v_ok := pl.state = 'confirmed' and pl.confirmed_revision_id = i.revision_id;
      elsif i.category = 'plan_reminder' then
        select * into rv from public.plan_revisions where id = i.revision_id;
        v_ok := pl.state = 'confirmed' and pl.confirmed_revision_id = i.revision_id and rv.starts_at > now();
      elsif i.category = 'plan_cancelled' then
        v_ok := pl.state = 'cancelled';
      end if;
    end if;
    if not coalesce(v_ok, false) then
      update public.notification_intents set state = 'cancelled', finished_at = now() where id = i.id; continue;
    end if;
    -- Silêncio no fuso de quem recebe: lembrete perde a validade; o resto espera o fim.
    v_local := now() at time zone p.time_zone;
    v_minute := extract(hour from v_local)::int * 60 + extract(minute from v_local)::int;
    if public.dc_in_window(v_minute, p.quiet_from, p.quiet_to) then
      if i.category = 'plan_reminder' then
        update public.notification_intents set state = 'expired', finished_at = now() where id = i.id;
      else
        update public.notification_intents
           set due_at = ((date_trunc('day', v_local) + make_interval(mins => p.quiet_to)
                          + case when date_trunc('day', v_local) + make_interval(mins => p.quiet_to) <= v_local
                                 then interval '1 day' else interval '0' end) at time zone p.time_zone)
         where id = i.id;
      end if;
      continue;
    end if;
    update public.notification_intents set state = 'sending', attempts = attempts + 1 where id = i.id;
    intent_id := i.id; recipient_id := i.recipient_id; category := i.category; locale := p.locale;
    object_id := i.object_id; starts_at := rv.starts_at;
    return next;
  end loop;
end $$;

revoke execute on function public.dc_claim_notifications(integer) from public;
