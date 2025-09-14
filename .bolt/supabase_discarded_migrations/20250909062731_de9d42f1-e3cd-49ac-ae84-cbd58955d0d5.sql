-- Add user_id column to materials table if it doesn't exist
ALTER TABLE public.materials 
ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE;

-- Update existing materials to have a user_id (for testing purposes, can be updated later)
-- This is just for existing data - new materials should set user_id on insert

-- CHUNKS table for storing material content chunks
CREATE TABLE IF NOT EXISTS public.material_chunks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  material_id uuid NOT NULL REFERENCES public.materials(id) ON DELETE CASCADE,
  chapter text, 
  section text, 
  page_range text, 
  content text NOT NULL,
  created_at timestamptz DEFAULT now()
);

-- Create custom enums for the question system
DO $$ 
BEGIN 
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'difficulty_level') THEN
    CREATE TYPE difficulty_level AS ENUM ('1','2','3','4','5'); 
  END IF;
EXCEPTION WHEN duplicate_object THEN NULL; 
END $$;

DO $$ 
BEGIN 
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'question_type') THEN
    CREATE TYPE question_type AS ENUM ('multiple_choice','short_answer','numeric','true_false','cloze','case_based'); 
  END IF;
EXCEPTION WHEN duplicate_object THEN NULL; 
END $$;

DO $$ 
BEGIN 
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'verdict') THEN
    CREATE TYPE verdict AS ENUM ('correct','incorrect','partially_correct'); 
  END IF;
EXCEPTION WHEN duplicate_object THEN NULL; 
END $$;

-- QUESTIONS table for storing generated questions
CREATE TABLE IF NOT EXISTS public.questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  material_id uuid NOT NULL REFERENCES public.materials(id) ON DELETE CASCADE,
  difficulty difficulty_level NOT NULL,
  qtype question_type NOT NULL,
  prompt text NOT NULL,
  choices jsonb,
  answer_key jsonb NOT NULL,
  concept_tags text[] DEFAULT '{}',
  grounding jsonb NOT NULL,
  model_item_id text UNIQUE,
  created_at timestamptz DEFAULT now()
);

-- ATTEMPTS table for storing user responses and grades
CREATE TABLE IF NOT EXISTS public.attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id uuid NOT NULL REFERENCES public.questions(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  student_response text,
  result verdict NOT NULL,
  feedback_brief text,
  correct_answer jsonb,
  review_recommendation jsonb,
  created_at timestamptz DEFAULT now()
);

-- Create a view for learner history (used for adaptive learning)
CREATE OR REPLACE VIEW public.learner_history AS
SELECT 
  a.user_id,
  q.material_id,
  q.model_item_id as question_model_id,
  (q.difficulty)::int as last_level,
  a.result as verdict,
  q.concept_tags
FROM public.attempts a
JOIN public.questions q ON q.id = a.question_id;

-- Enable Row Level Security on all new tables
ALTER TABLE public.material_chunks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attempts ENABLE ROW LEVEL SECURITY;

-- RLS Policies for material_chunks (accessible if user owns the material)
CREATE POLICY IF NOT EXISTS "own_chunks" ON public.material_chunks
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.materials m 
      WHERE m.id = material_id 
      AND (m.user_id = auth.uid() OR m.user_id IS NULL)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.materials m 
      WHERE m.id = material_id 
      AND (m.user_id = auth.uid() OR m.user_id IS NULL)
    )
  );

-- RLS Policies for questions (user can only access their own questions)
CREATE POLICY IF NOT EXISTS "own_questions" ON public.questions
  FOR ALL USING (auth.uid() = user_id) 
  WITH CHECK (auth.uid() = user_id);

-- RLS Policies for attempts (user can only access their own attempts)
CREATE POLICY IF NOT EXISTS "own_attempts" ON public.attempts
  FOR ALL USING (auth.uid() = user_id) 
  WITH CHECK (auth.uid() = user_id);

-- Update the existing materials RLS policy to be more permissive for now
DROP POLICY IF EXISTS "Allow all operations on Materials" ON public.materials;

CREATE POLICY IF NOT EXISTS "materials_access" ON public.materials
  FOR ALL USING (user_id = auth.uid() OR user_id IS NULL)
  WITH CHECK (user_id = auth.uid() OR user_id IS NULL);

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_material_chunks_material_id ON public.material_chunks(material_id);
CREATE INDEX IF NOT EXISTS idx_questions_user_id ON public.questions(user_id);
CREATE INDEX IF NOT EXISTS idx_questions_material_id ON public.questions(material_id);
CREATE INDEX IF NOT EXISTS idx_attempts_user_id ON public.attempts(user_id);
CREATE INDEX IF NOT EXISTS idx_attempts_question_id ON public.attempts(question_id);