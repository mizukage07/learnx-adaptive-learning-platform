-- Add user_id column to materials table if it doesn't exist
ALTER TABLE public.materials 
ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE;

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

-- Drop existing policies before creating new ones
DROP POLICY IF EXISTS "own_chunks" ON public.material_chunks;
DROP POLICY IF EXISTS "own_questions" ON public.questions;
DROP POLICY IF EXISTS "own_attempts" ON public.attempts;
DROP POLICY IF EXISTS "Allow all operations on Materials" ON public.materials;
DROP POLICY IF EXISTS "materials_access" ON public.materials;

-- RLS Policies for material_chunks (accessible if user owns the material)
CREATE POLICY "own_chunks" ON public.material_chunks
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
CREATE POLICY "own_questions" ON public.questions
  FOR ALL USING (auth.uid() = user_id) 
  WITH CHECK (auth.uid() = user_id);

-- RLS Policies for attempts (user can only access their own attempts)
CREATE POLICY "own_attempts" ON public.attempts
  FOR ALL USING (auth.uid() = user_id) 
  WITH CHECK (auth.uid() = user_id);

-- Update the existing materials RLS policy to be more permissive for now
CREATE POLICY "materials_access" ON public.materials
  FOR ALL USING (user_id = auth.uid() OR user_id IS NULL)
  WITH CHECK (user_id = auth.uid() OR user_id IS NULL);

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_material_chunks_material_id ON public.material_chunks(material_id);
CREATE INDEX IF NOT EXISTS idx_questions_user_id ON public.questions(user_id);
CREATE INDEX IF NOT EXISTS idx_questions_material_id ON public.questions(material_id);
CREATE INDEX IF NOT EXISTS idx_attempts_user_id ON public.attempts(user_id);
CREATE INDEX IF NOT EXISTS idx_attempts_question_id ON public.attempts(question_id);

-- Seed some sample material chunks for testing (using existing materials)
INSERT INTO public.material_chunks (material_id, chapter, section, page_range, content) VALUES
('3d00943d-00af-4f27-b4bd-3372876860b9', '1', '1.1', '1-3', 'English composition begins with understanding the fundamental elements of clear, effective writing. The foundation of good writing lies in developing a strong thesis statement that clearly expresses the main argument or purpose of your essay. This central idea should guide every paragraph and sentence that follows.'),
('3d00943d-00af-4f27-b4bd-3372876860b9', '1', '1.2', '4-7', 'Paragraph structure follows a logical pattern: topic sentence, supporting evidence, analysis, and transition. Each paragraph should focus on a single main idea that supports your thesis. Use specific examples and evidence to support your claims, and always explain how this evidence relates to your main argument.'),
('3d00943d-00af-4f27-b4bd-3372876860b9', '2', '2.1', '8-12', 'Grammar and style form the technical foundation of effective writing. Proper sentence structure includes subject-verb agreement, correct punctuation, and varied sentence lengths to create rhythm and flow. Avoid common mistakes like run-on sentences, comma splices, and unclear pronoun references.'),
('10e683bd-8ad5-4000-ac15-5b19e1c5122f', '1', '1.1', '1-5', 'The American colonial period (1607-1776) established the foundation for what would become the United States. Early settlements at Jamestown and Plymouth faced significant challenges including disease, starvation, and conflicts with Native American tribes. The colonial economy developed around agriculture, trade, and eventually manufacturing.'),
('10e683bd-8ad5-4000-ac15-5b19e1c5122f', '1', '1.2', '6-10', 'Colonial governance evolved from company charters to royal colonies to proprietary grants. The development of colonial assemblies provided early experience in self-government, though British control remained strong through governors and trade regulations. Tensions over taxation and representation would eventually lead to revolution.');