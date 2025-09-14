-- Add Subject, Question, and Answer columns to the existing Cards table
ALTER TABLE public.cards 
ADD COLUMN subject TEXT,
ADD COLUMN question TEXT,
ADD COLUMN answer TEXT;