-- Lets the reminder function (service role only) read its keys from Supabase Vault.
-- The secrets themselves (vapid_public, vapid_private, cron_secret) live in Vault, not in this repo.
create or replace function public.get_reminder_secrets()
returns table(name text, secret text)
language sql security definer set search_path = ''
as $$
  select name, decrypted_secret from vault.decrypted_secrets
  where name in ('vapid_public','vapid_private','cron_secret');
$$;
revoke all on function public.get_reminder_secrets() from public, anon, authenticated;
grant execute on function public.get_reminder_secrets() to service_role;

-- Runs the reminder function every minute, and tidies the log nightly.
select cron.schedule('send-reminders-every-minute', '* * * * *', $$
  select net.http_post(
    url := 'https://yhtmvuhejwqthgzdxmnc.supabase.co/functions/v1/send-reminders',
    headers := jsonb_build_object('Content-Type','application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')),
    body := '{}'::jsonb
  );
$$);
select cron.schedule('prune-reminder-log', '0 4 * * *', $$ delete from public.reminder_log where day < current_date - 3 $$);
