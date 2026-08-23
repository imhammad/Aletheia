create table public.ai_usage (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  endpoint text not null,
  used_on date not null default current_date,
  request_count int not null default 1,
  unique (user_id, endpoint, used_on)
);

alter table public.ai_usage enable row level security;

create policy "Users can view their own usage" on public.ai_usage
  for select using (auth.uid() = user_id);