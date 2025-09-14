-- Create table for storing user highlights on materials
create table if not exists public.material_highlights (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  material_id uuid not null references public.materials(id) on delete cascade,
  page int not null check (page > 0),
  kind text not null check (kind in ('search','answer','user')),
  color text,
  rects jsonb not null,         -- array of {x,y,w,h} normalized 0..1
  text text,
  created_at timestamptz not null default now()
);

-- Enable Row Level Security
alter table public.material_highlights enable row level security;

-- Create policy for users to manage their own highlights
create policy "Users can manage their own highlights"
on public.material_highlights
for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Create index for efficient queries
create index on public.material_highlights (user_id, material_id, page);