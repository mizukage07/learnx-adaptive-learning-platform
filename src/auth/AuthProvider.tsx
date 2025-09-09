import { createContext, useContext, useEffect, useState } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

type AuthCtx = {
  user: User | null;
  session: Session | null;
  loading: boolean;
  signInWithOtp: (email: string) => Promise<void>;
  signInWithGithub: () => Promise<void>;
  signInAnonymously: () => Promise<void>;
  signOut: () => Promise<void>;
};

const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      // Debug environment configuration
      const cfg = {
        url: "https://gelfgbzyujbyhvcbbhck.supabase.co", // Direct from client.ts
        anonKey: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdlbGZnYnp5dWpieWh2Y2JiaGNrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTUzMjE5MTcsImV4cCI6MjA3MDg5NzkxN30.Nv8OfOCpByqLjNCwLfbB-n7717oCgFEhn3pXB9W2WJg" // Direct from client.ts
      };
      console.log("🔐 Supabase env check:", cfg);

      const { data: { session } } = await supabase.auth.getSession();
      console.log("🔐 Initial session?", !!session);
      if (session) {
        console.log("🔐 Initial session details:", {
          userId: session.user?.id,
          email: session.user?.email,
          expiresAt: session.expires_at ? new Date(session.expires_at * 1000) : "none"
        });
      }
    })();

    console.log("🔐 AuthProvider: Initializing auth listeners...");
    
    // Set up auth state listener FIRST
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, session) => {
        console.log("🔐 Auth State Change:", { 
          event, 
          sessionExists: !!session,
          userId: session?.user?.id,
          userEmail: session?.user?.email,
          accessToken: session?.access_token ? "present" : "missing",
          refreshToken: session?.refresh_token ? "present" : "missing",
          expiresAt: session?.expires_at ? new Date(session.expires_at * 1000) : "none"
        });
        
        setSession(session);
        setUser(session?.user ?? null);
        
        if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
          console.log("🔐 Auth: Setting loading to false for event:", event);
          setLoading(false);
        }
        
        if (event === 'SIGNED_OUT') {
          console.log("🔐 Auth: User signed out");
          setLoading(false);
        }
        
        if (event === 'TOKEN_REFRESHED') {
          console.log("🔐 Auth: Token refreshed successfully");
        }
      }
    );

    // THEN check for existing session
    console.log("🔐 AuthProvider: Checking for existing session...");
    supabase.auth.getSession().then(({ data: { session }, error }) => {
      if (error) {
        console.error("🔐 Auth: Error getting session:", error);
      } else {
        console.log("🔐 Auth: Initial session check:", {
          sessionExists: !!session,
          userId: session?.user?.id,
          userEmail: session?.user?.email
        });
      }
      
      setSession(session);
      setUser(session?.user ?? null);
      setLoading(false);
    });

    return () => {
      console.log("🔐 AuthProvider: Cleaning up auth subscription");
      subscription.unsubscribe();
    };
  }, []);

  const signInWithOtp = async (email: string) => {
    const redirectUrl = `${window.location.origin}/`;
    console.log("🔐 Auth: Sending magic link to:", email);
    console.log("🔐 Auth: Redirect URL set to:", redirectUrl);
    
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: {
        emailRedirectTo: redirectUrl
      }
    });
    
    if (error) {
      console.error("🔐 Auth: Magic link error:", error);
      throw error;
    }
    
    console.log("🔐 Auth: Magic link sent successfully");
  };

  const signInWithGithub = async () => {
    const redirectUrl = `${window.location.origin}/`;
    console.log("🔐 Auth: Attempting GitHub OAuth");
    console.log("🔐 Auth: GitHub redirect URL:", redirectUrl);
    
    const { error } = await supabase.auth.signInWithOAuth({ 
      provider: "github",
      options: {
        redirectTo: redirectUrl
      }
    });
    
    if (error) {
      console.error("🔐 Auth: GitHub OAuth error:", error);
      throw error;
    }
    
    console.log("🔐 Auth: GitHub OAuth initiated");
  };

  const signInAnonymously = async () => {
    console.log("🔐 Auth: Attempting anonymous sign-in");
    
    const { error } = await supabase.auth.signInAnonymously();
    
    if (error) {
      console.error("🔐 Auth: Anonymous sign-in error:", error);
      throw error;
    }
    
    console.log("🔐 Auth: Anonymous sign-in successful");
  };

  const signOut = async () => {
    console.log("🔐 Auth: Signing out user");
    
    const { error } = await supabase.auth.signOut();
    
    if (error) {
      console.error("🔐 Auth: Sign out error:", error);
      throw error;
    }
    
    console.log("🔐 Auth: Sign out successful");
  };

  return (
    <Ctx.Provider value={{ user, session, loading, signInWithOtp, signInWithGithub, signInAnonymously, signOut }}>
      {children}
    </Ctx.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}