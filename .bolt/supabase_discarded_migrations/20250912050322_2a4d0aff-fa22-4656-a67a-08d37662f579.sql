-- Add user_id column to Cards table for RLS
ALTER TABLE public."Cards" ADD COLUMN user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE;

-- Update the RLS policy for Cards table to use user_id
DROP POLICY IF EXISTS "Allow all operations on Cards" ON public."Cards";

CREATE POLICY "Cards users can view their own cards" 
ON public."Cards" 
FOR SELECT 
USING (auth.uid() = user_id);

CREATE POLICY "Cards users can insert their own cards" 
ON public."Cards" 
FOR INSERT 
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Cards users can update their own cards" 
ON public."Cards" 
FOR UPDATE 
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Cards users can delete their own cards" 
ON public."Cards" 
FOR DELETE 
USING (auth.uid() = user_id);

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_cards_user_id_created_at ON public."Cards" (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_questions_user_id_material_created_at ON public.questions (user_id, material_id, created_at DESC);

-- Create unified view for better performance
CREATE OR REPLACE VIEW public.user_flashcards_unified AS
SELECT
  'manual'::text as source,
  c.id::text as id,
  c.user_id,
  c.question as question_text,
  c.answer as answer_text,
  c.subject,
  c.course,
  null::uuid as material_id,
  null::text as material_title,
  null::text as difficulty,
  c.created_at
FROM public."Cards" c
UNION ALL
SELECT
  'ai'::text as source,
  q.id::text as id,
  q.user_id,
  q.question_text,
  q.answer_text,
  m.subject,
  m.course,
  q.material_id,
  m.title as material_title,
  q.difficulty,
  q.created_at
FROM public.questions q
LEFT JOIN public.materials m ON m.id = q.material_id
WHERE q.created_by = 'ai';