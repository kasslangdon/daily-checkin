-- Checklist items, daily check-offs, push subscriptions and reminder log.
create table public.settings (
  user_id uuid primary key references auth.users(id) on delete cascade default auth.uid(),
  timezone text not null default 'America/New_York',
  updated_at timestamptz not null default now()
);

create table public.items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  title text not null check (char_length(title) between 1 and 120),
  times text[] not null default '{}',
  active boolean not null default true,
  sort int not null default 0,
  created_at timestamptz not null default now()
);
create index on public.items(user_id);

create table public.completions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  item_id uuid not null references public.items(id) on delete cascade,
  day date not null,
  slot int not null default 0,
  created_at timestamptz not null default now(),
  unique (item_id, day, slot)
);
create index on public.completions(user_id, day);

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
create index on public.push_subscriptions(user_id);

create table public.reminder_log (
  item_id uuid not null references public.items(id) on delete cascade,
  day date not null,
  at_time text not null,
  sent_at timestamptz not null default now(),
  primary key (item_id, day, at_time)
);

alter table public.settings enable row level security;
alter table public.items enable row level security;
alter table public.completions enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.reminder_log enable row level security;

create policy "own settings" on public.settings for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own items" on public.items for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own completions" on public.completions for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own subscriptions" on public.push_subscriptions for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create extension if not exists pg_cron;
create extension if not exists pg_net;
