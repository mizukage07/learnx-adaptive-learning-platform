import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";

export default function AuthBootstrap() {
  useEffect(() => {
    (async () => {
      try {
        // If returning from email link / PKCE, exchange ?code= for a session
        const url = new URL(window.location.href);
        const code = url.searchParams.get("code");
        const error = url.searchParams.get("error");

        console.log("🔐 AuthBootstrap: URL params check", { 
          hasCode: !!code, 
          hasError: !!error,
          fullUrl: window.location.href 
        });

        if (error) {
          console.error("🔐 Auth error from redirect:", error);
        }

        if (code) {
          console.log("🔐 AuthBootstrap: Exchanging code for session...");
          const { data, error: exErr } = await supabase.auth.exchangeCodeForSession(code);
          
          if (exErr) {
            console.error("🔐 exchangeCodeForSession error:", exErr.message);
          } else {
            // Clean up the URL (remove ?code=…)
            window.history.replaceState({}, document.title, url.pathname + url.hash);
            console.log("🔐 Auth session established:", !!data.session);
            console.log("🔐 Session details:", {
              userId: data.session?.user?.id,
              email: data.session?.user?.email,
              expiresAt: data.session?.expires_at ? new Date(data.session.expires_at * 1000) : "none"
            });
          }
        }
      } catch (e) {
        console.error("🔐 Auth bootstrap exception:", e);
      }
    })();
  }, []);

  return null;
}