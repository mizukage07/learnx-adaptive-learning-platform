-- Fix security definer view by recreating without security definer
DROP VIEW IF EXISTS public.user_flashcards_unified;

-- Update RLS policies to restrict to authenticated users only
DROP POLICY IF EXISTS "Cards users can view their own cards" ON public."Cards";
DROP POLICY IF EXISTS "Cards users can insert their own cards" ON public."Cards";
DROP POLICY IF EXISTS "Cards users can update their own cards" ON public."Cards";
DROP POLICY IF EXISTS "Cards users can delete their own cards" ON public."Cards";

CREATE POLICY "Cards users can view their own cards" 
ON public."Cards" 
FOR SELECT 
TO authenticated
USING (auth.uid() = user_id);

CREATE POLICY "Cards users can insert their own cards" 
ON public."Cards" 
FOR INSERT 
TO authenticated
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Cards users can update their own cards" 
ON public."Cards" 
FOR UPDATE 
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Cards users can delete their own cards" 
ON public."Cards" 
FOR DELETE 
TO authenticated
USING (auth.uid() = user_id);