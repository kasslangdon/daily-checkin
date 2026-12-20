-- End-of-day mood check-in: feelings + a 1 (great) to 5 (rough) day rating.
create table public.mood_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  day date not null,
  rating int check (rating between 1 and 5),
  feelings text[] not null default '{}',
  updated_at timestamptz not null default now(),
  unique (user_id, day)
);
alter table public.mood_logs enable row level security;
create policy "own moods" on public.mood_logs for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

alter table public.settings add column mood_time text not null default '20:30';

create table public.mood_reminders_sent (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  primary key (user_id, day)
);
alter table public.mood_reminders_sent enable row level security;
