-- Create storage policies for materials bucket to allow uploads

-- Allow anyone to upload files to the materials bucket
CREATE POLICY "Allow uploads to materials bucket"
ON storage.objects
FOR INSERT
WITH CHECK (bucket_id = 'materials');

-- Allow anyone to view files in the materials bucket (needed for downloads)
CREATE POLICY "Allow viewing materials"
ON storage.objects
FOR SELECT
USING (bucket_id = 'materials');

-- Allow anyone to delete files in the materials bucket (optional, for file management)
CREATE POLICY "Allow deleting from materials bucket"
ON storage.objects
FOR DELETE
USING (bucket_id = 'materials');