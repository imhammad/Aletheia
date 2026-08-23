create policy "Users can insert their own usage" on public.ai_usage
  for insert with check (auth.uid() = user_id);

create policy "Users can update their own usage" on public.ai_usage
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);