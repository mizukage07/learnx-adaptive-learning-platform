-- Add columns for PDF to Word conversion tracking
ALTER TABLE materials 
ADD COLUMN IF NOT EXISTS converted_file_path text,
ADD COLUMN IF NOT EXISTS conversion_status text DEFAULT 'pending';

-- Update existing PDF materials to have conversion status
UPDATE materials 
SET conversion_status = 'pending' 
WHERE file_type = 'application/pdf' AND conversion_status IS NULL;