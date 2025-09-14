-- Fix security issue: Set search_path for the function
CREATE OR REPLACE FUNCTION calculate_reading_time()
RETURNS TRIGGER 
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.word_count IS NOT NULL THEN
    -- Average reading speed: 200 words per minute
    NEW.reading_time_minutes := CEILING(NEW.word_count::float / 200);
  END IF;
  RETURN NEW;
END;
$$;