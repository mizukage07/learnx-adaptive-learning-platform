# Database Setup Instructions

## Required Database Schema

Run this SQL in your Supabase SQL editor to create the missing tables:

```sql
-- MATERIAL CHUNKS
create table if not exists public.material_chunks (
  id uuid primary key default gen_random_uuid(),
  material_id uuid not null references public.materials(id) on delete cascade,
  chapter text, 
  section text, 
  page_range text, 
  content text not null,
  created_at timestamptz default now()
);

-- QUESTIONS
do $$ begin
  create type difficulty_level as enum ('1','2','3','4','5');
exception when duplicate_object then null; end $$;

do $$ begin
  create type question_type as enum ('multiple_choice','short_answer','numeric','true_false','cloze','case_based');
exception when duplicate_object then null; end $$;

create table if not exists public.questions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  material_id uuid not null references public.materials(id) on delete cascade,
  difficulty difficulty_level not null,
  qtype question_type not null,
  prompt text not null,
  choices jsonb,
  answer_key jsonb not null,
  concept_tags text[] default '{}',
  grounding jsonb not null,
  model_item_id text unique,
  created_at timestamptz default now()
);

-- ATTEMPTS
do $$ begin
  create type verdict as enum ('correct','incorrect','partially_correct');
exception when duplicate_object then null; end $$;

create table if not exists public.attempts (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  student_response text,
  result verdict not null,
  feedback_brief text,
  correct_answer jsonb,
  review_recommendation jsonb,
  created_at timestamptz default now()
);

-- LEARNER HISTORY VIEW
create or replace view public.learner_history as
select 
  a.user_id,
  q.material_id,
  q.model_item_id as question_model_id,
  (q.difficulty)::int as last_level,
  a.result as verdict,
  q.concept_tags
from public.attempts a
join public.questions q on q.id = a.question_id;

-- RLS
alter table public.material_chunks enable row level security;
alter table public.questions enable row level security;
alter table public.attempts enable row level security;

create policy if not exists "own chunks" on public.material_chunks
  for all using (exists (select 1 from public.materials m where m.id=material_id and m.user_id=auth.uid()))
  with check (exists (select 1 from public.materials m where m.id=material_id and m.user_id=auth.uid()));

create policy if not exists "own questions" on public.questions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy if not exists "own attempts" on public.attempts
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Add indexes for performance
create index if not exists material_chunks_material_id_idx on public.material_chunks(material_id);
create index if not exists questions_material_id_idx on public.questions(material_id);
create index if not exists attempts_question_id_idx on public.attempts(question_id);
create index if not exists attempts_user_id_idx on public.attempts(user_id);
```

## Next Steps

1. **Apply Database Schema**: Run the SQL above in Supabase SQL editor
2. **Verify Edge Functions**: The `generate-flashcards` and `grade-response` functions are deployed with JWT verification disabled for easier testing
3. **Test Material Processing**: Use the MaterialProcessor component in the Library to prepare materials
4. **Test AI Generation**: Try the "AI Study Session" button on any processed material

## Environment Variables Set

- ✅ `OPENAI_API_KEY` - Added as Supabase secret
- ✅ Edge functions configured with CORS support
- ✅ JWT verification disabled for testing

## Troubleshooting

If you get "Failed to fetch" errors:
1. Ensure the database schema is applied
2. Verify materials have been processed (have content chunks)
3. Check the Supabase edge functions are deployed
4. Check browser console for detailed error messages