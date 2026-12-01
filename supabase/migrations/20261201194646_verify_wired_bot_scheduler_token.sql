create function public.wired_verify_bot_scheduler_token(request_token text)
returns boolean language sql stable security definer set search_path = ''
as $$
 select exists (
  select 1 from vault.decrypted_secrets s
  cross join generate_series(floor(extract(epoch from now()) / 60)::bigint - 1,
                             floor(extract(epoch from now()) / 60)::bigint) tick(minute)
  where s.name = 'wired_bot_ai_cron_token'
    and encode(extensions.hmac(tick.minute::text, s.decrypted_secret, 'sha256'), 'hex') = request_token
 )
$$;
revoke all on function public.wired_verify_bot_scheduler_token(text) from public, anon, authenticated;
grant execute on function public.wired_verify_bot_scheduler_token(text) to service_role;
