-- Add columns for enhanced material content processing
ALTER TABLE public.materials 
ADD COLUMN IF NOT EXISTS extracted_text text,
ADD COLUMN IF NOT EXISTS ai_summary text,
ADD COLUMN IF NOT EXISTS key_concepts text[],
ADD COLUMN IF NOT EXISTS processing_status text DEFAULT 'pending',
ADD COLUMN IF NOT EXISTS word_count integer,
ADD COLUMN IF NOT EXISTS reading_time_minutes integer;

-- Create index for better search performance on extracted text
CREATE INDEX IF NOT EXISTS idx_materials_extracted_text_gin ON public.materials USING gin(to_tsvector('english', extracted_text));

-- Create index for processing status
CREATE INDEX IF NOT EXISTS idx_materials_processing_status ON public.materials(processing_status);

-- Add function to update reading time based on word count
CREATE OR REPLACE FUNCTION calculate_reading_time()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.word_count IS NOT NULL THEN
    -- Average reading speed: 200 words per minute
    NEW.reading_time_minutes := CEILING(NEW.word_count::float / 200);
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger to automatically calculate reading time
DROP TRIGGER IF EXISTS trigger_calculate_reading_time ON public.materials;
CREATE TRIGGER trigger_calculate_reading_time
  BEFORE INSERT OR UPDATE OF word_count ON public.materials
  FOR EACH ROW
  EXECUTE FUNCTION calculate_reading_time();