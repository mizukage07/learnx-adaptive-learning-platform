-- Enable helpful extensions
create extension if not exists "uuid-ossp";
create extension if not exists "pgcrypto";

-- MATERIAL CHUNKS
create table if not exists public.material_chunks (
  id uuid primary key default gen_random_uuid(),
  material_id uuid not null references public.materials(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  chunk_index int not null,
  content text not null,
  token_count int,
  created_at timestamptz not null default now()
);
create index if not exists idx_material_chunks_material on public.material_chunks(material_id, chunk_index);
create index if not exists idx_material_chunks_user on public.material_chunks(user_id);
alter table public.material_chunks enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where policyname='material_chunks_select_own') then
    create policy "material_chunks_select_own" on public.material_chunks
      for select using (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where policyname='material_chunks_insert_own') then
    create policy "material_chunks_insert_own" on public.material_chunks
      for insert with check (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where policyname='material_chunks_update_own') then
    create policy "material_chunks_update_own" on public.material_chunks
      for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where policyname='material_chunks_delete_own') then
    create policy "material_chunks_delete_own" on public.material_chunks
      for delete using (auth.uid() = user_id);
  end if;
end$$;

-- QUESTIONS
create table if not exists public.questions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  material_id uuid not null references public.materials(id) on delete cascade,
  chunk_id uuid references public.material_chunks(id) on delete set null,
  question_text text not null,
  answer_text text not null,
  difficulty text not null default 'easy' check (difficulty in ('easy','medium','hard')),
  created_by text not null default 'ai' check (created_by in ('ai','user')),
  created_at timestamptz not null default now()
);
create index if not exists idx_questions_user on public.questions(user_id);
create index if not exists idx_questions_material on public.questions(material_id);
alter table public.questions enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where policyname='questions_select_own') then
    create policy "questions_select_own" on public.questions
      for select using (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where policyname='questions_cud_own') then
    create policy "questions_cud_own" on public.questions
      using (auth.uid() = user_id) with check (auth.uid() = user_id);
  end if;
end$$;

-- ATTEMPTS
create table if not exists public.attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete cascade,
  is_correct boolean,
  user_answer text,
  feedback text,
  created_at timestamptz not null default now()
);
create index if not exists idx_attempts_user on public.attempts(user_id);
create index if not exists idx_attempts_question on public.attempts(question_id);
alter table public.attempts enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where policyname='attempts_select_own') then
    create policy "attempts_select_own" on public.attempts
      for select using (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where policyname='attempts_cud_own') then
    create policy "attempts_cud_own" on public.attempts
      using (auth.uid() = user_id) with check (auth.uid() = user_id);
  end if;
end$$;

-- LEARNER HISTORY
create table if not exists public.learner_history (
  user_id uuid not null references auth.users(id) on delete cascade,
  material_id uuid not null references public.materials(id) on delete cascade,
  mastery numeric not null default 0 check (mastery >= 0 and mastery <= 1),
  last_activity timestamptz not null default now(),
  primary key (user_id, material_id)
);
create index if not exists idx_learner_history_user on public.learner_history(user_id);
create index if not exists idx_learner_history_material on public.learner_history(material_id);
alter table public.learner_history enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where policyname='learner_history_select_own') then
    create policy "learner_history_select_own" on public.learner_history
      for select using (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where policyname='learner_history_upsert_own') then
    create policy "learner_history_upsert_own" on public.learner_history
      using (auth.uid() = user_id) with check (auth.uid() = user_id);
  end if;
end$$;

-- RPC: update_mastery (used by grade-response)
create or replace function public.update_mastery(
  p_user_id uuid,
  p_material_id uuid,
  p_correct boolean
) returns void
language plpgsql
security invoker
as $$
begin
  insert into public.learner_history(user_id, material_id, mastery, last_activity)
  values (p_user_id, p_material_id, case when p_correct then 0.6 else 0.4 end, now())
  on conflict (user_id, material_id) do update
    set mastery = greatest(0, least(1, learner_history.mastery + case when p_correct then 0.05 else -0.02 end)),
        last_activity = now();
end;
$$;

-- Allow signed-in users to call the function (RLS still applies to table writes)
grant execute on function public.update_mastery(uuid, uuid, boolean) to authenticated;