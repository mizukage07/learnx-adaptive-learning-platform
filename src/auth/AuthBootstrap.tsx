import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";

export default function AuthBootstrap() {
  useEffect(() => {
    (async () => {
      try {
        // Check if we already have a session to avoid unnecessary exchanges
        const { data: { session } } = await supabase.auth.getSession();
        if (session) return; // already authenticated, nothing to do

        const url = new URL(window.location.href);
        const code = url.searchParams.get("code");
        const error = url.searchParams.get("error");
        const errorDesc = url.searchParams.get("error_description");

        console.log("🔐 AuthBootstrap: URL params check", { 
          hasCode: !!code, 
          hasError: !!error,
          errorDesc,
          fullUrl: window.location.href 
        });

        // Handle auth errors from redirect
        if (error || errorDesc) {
          console.error("🔐 Auth redirect error:", { error, errorDesc });
        }

        // Only attempt exchange if we actually have a code param
        if (code) {
          console.log("🔐 AuthBootstrap: Exchanging code for session...");
          // ✅ Correct API shape: string parameter
          const { data, error: exErr } = await supabase.auth.exchangeCodeForSession(code);
          
          if (exErr) {
            console.error("🔐 exchangeCodeForSession failed:", exErr.message);
          } else {
            console.log("🔐 Auth session established:", !!data.session);
            console.log("🔐 Session details:", {
              userId: data.session?.user?.id,
              email: data.session?.user?.email,
              expiresAt: data.session?.expires_at ? new Date(data.session.expires_at * 1000) : "none"
            });
          }
        }

        // Clean up the URL regardless of outcome (remove query params)
        if (code || error) {
          const cleanPath = url.pathname + (url.hash ?? "");
          window.history.replaceState({}, document.title, cleanPath);
        }
      } catch (e: any) {
        console.error("🔐 AuthBootstrap fatal:", e?.message || e);
      }
    })();
  }, []);

  return null;
}