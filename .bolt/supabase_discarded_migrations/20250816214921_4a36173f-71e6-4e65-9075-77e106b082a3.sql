-- Add RLS policies for the Cards table
-- Enable RLS on Cards table (it should already be enabled but ensuring it is)
ALTER TABLE public."Cards" ENABLE ROW LEVEL SECURITY;

-- Create basic RLS policies for Cards table
-- For now, allowing all operations since no user authentication is implemented yet
CREATE POLICY "Allow all operations on Cards" ON public."Cards"
  FOR ALL USING (true)
  WITH CHECK (true);