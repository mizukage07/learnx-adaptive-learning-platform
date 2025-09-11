import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export function useSignedUrl(bucket: string | undefined, path: string | undefined, expires = 60 * 30) {
  const [url, setUrl] = useState<string>();
  
  useEffect(() => {
    let cancelled = false;
    
    (async () => {
      if (!bucket || !path) return;
      
      try {
        const { data, error } = await supabase.storage
          .from(bucket)
          .createSignedUrl(path, expires);
          
        if (!cancelled && data?.signedUrl && !error) {
          setUrl(data.signedUrl);
        }
      } catch (error) {
        console.error('Error creating signed URL:', error);
      }
    })();
    
    return () => { 
      cancelled = true; 
    };
  }, [bucket, path, expires]);
  
  return url;
}