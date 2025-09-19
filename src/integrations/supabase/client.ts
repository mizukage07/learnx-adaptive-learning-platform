// Replaced Supabase client with our API client for Replit migration
import { apiClient } from '../../lib/api';

// Import the API client like this:
// import { supabase } from "@/integrations/supabase/client";

export const supabase = apiClient;