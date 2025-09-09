import { useCallback, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export function useGuestLogin() {
  const [loading, setLoading] = useState(false);
  
  const guestLogin = useCallback(async () => {
    setLoading(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (session) return { ok: true }; // already signed in

      const { error } = await supabase.auth.signInAnonymously();
      if (error) {
        // Normalize common errors for better UX
        const msg = String(error.message || error);
        if (msg.includes("Anonymous sign-ins are disabled")) {
          return { ok: false, reason: "disabled" as const, message: "Guest login is disabled in Supabase." };
        }
        if (msg.includes("redirect") || msg.includes("URL")) {
          return { ok: false, reason: "redirect" as const, message: "Redirect URL not allowed. Check URL config." };
        }
        return { ok: false, reason: "other" as const, message: msg };
      }
      return { ok: true };
    } finally {
      setLoading(false);
    }
  }, []);

  return { guestLogin, loading };
}