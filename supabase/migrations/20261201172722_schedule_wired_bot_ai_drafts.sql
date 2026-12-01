revoke all on table net.http_request_queue from public, anon, authenticated;

select vault.update_secret(id, encode(extensions.gen_random_bytes(32), 'hex'))
from vault.secrets where name = 'wired_bot_ai_cron_token';

select cron.schedule('wired-bot-ai-draft', '40 * * * *', $cron$
select net.http_post(
 url => 'https://kovvnvvkopqkgjmcvvdw.supabase.co/functions/v1/wired-bot-ai',
 headers => jsonb_build_object('Content-Type','application/json','x-wired-bot-token',(select decrypted_secret from vault.decrypted_secrets where name='wired_bot_ai_cron_token')),
 timeout_milliseconds => 40000
) as request_id;
$cron$);