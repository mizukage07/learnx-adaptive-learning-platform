-- Create Materials table
CREATE TABLE public.materials (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT,
  subject TEXT,
  course TEXT,
  file_name TEXT NOT NULL,
  file_path TEXT NOT NULL,
  file_size BIGINT,
  file_type TEXT,
  upload_date TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS on Materials table
ALTER TABLE public.materials ENABLE ROW LEVEL SECURITY;

-- Create RLS policies for Materials
CREATE POLICY "Allow all operations on Materials" 
ON public.materials 
FOR ALL 
USING (true) 
WITH CHECK (true);

-- Add material_id column to Cards table (note: Cards with capital C)
ALTER TABLE public."Cards" 
ADD COLUMN material_id UUID REFERENCES public.materials(id) ON DELETE SET NULL;

-- Create storage bucket for materials
INSERT INTO storage.buckets (id, name, public) 
VALUES ('materials', 'materials', false);

-- Create storage policies for materials bucket
CREATE POLICY "Allow all operations on materials bucket" 
ON storage.objects 
FOR ALL 
USING (bucket_id = 'materials') 
WITH CHECK (bucket_id = 'materials');