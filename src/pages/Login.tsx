import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/auth/AuthProvider";
import { useGuestLogin } from "@/auth/useGuestLogin";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { Mail, Github, UserX, Loader2, GraduationCap } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

export default function Login() {
  const { signInWithOtp, signInWithGithub, user, loading } = useAuth();
  const { guestLogin, loading: guestLoading } = useGuestLogin();
  const [email, setEmail] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [emailSent, setEmailSent] = useState(false);
  const navigate = useNavigate();
  const { toast } = useToast();

  // Auto-redirect when a session appears (works for magic link, GitHub, or guest)
  useEffect(() => {
    const sub = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        navigate("/", { replace: true });
      }
    });
    return () => sub.data.subscription.unsubscribe();
  }, [navigate]);

  // Fallback redirect for existing sessions
  useEffect(() => {
    if (user && !loading) {
      navigate("/", { replace: true });
    }
  }, [user, loading, navigate]);

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    
    setIsLoading(true);
    try {
      await signInWithOtp(email);
      setEmailSent(true);
      toast({
        title: "Magic link sent!",
        description: "Check your email for the login link.",
      });
    } catch (error) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to send magic link",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleGithubLogin = async () => {
    setIsLoading(true);
    try {
      await signInWithGithub();
    } catch (error) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to sign in with GitHub",
        variant: "destructive",
      });
      setIsLoading(false);
    }
  };

  const handleAnonymousLogin = async () => {
    const res = await guestLogin();
    if (res.ok) {
      toast({
        title: "Signed in as guest",
        description: "You can study without creating an account.",
      });
      navigate("/", { replace: true });
      return;
    }
    
    // Friendly error messages per cause
    if (res.reason === "disabled") {
      toast({
        title: "Guest login unavailable",
        description: "Enable Anonymous auth in Supabase Dashboard → Authentication → Providers.",
        variant: "destructive",
      });
      return;
    }
    
    if (res.reason === "redirect") {
      toast({
        title: "Configuration issue",
        description: "Add your app URL in Authentication → URL Configuration.",
        variant: "destructive",
      });
      return;
    }
    
    toast({
      title: "Error",
      description: res.message || "Unable to sign in as guest.",
      variant: "destructive",
    });
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center space-y-2">
          <div className="flex justify-center">
            <GraduationCap className="h-12 w-12 text-primary" />
          </div>
          <CardTitle className="text-2xl font-bold">Welcome Back</CardTitle>
          <CardDescription>
            Sign in to access your adaptive study materials
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {!emailSent ? (
            <>
              <form onSubmit={handleEmailLogin} className="space-y-3">
                <div className="space-y-2">
                  <Input
                    type="email"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    disabled={isLoading}
                    className="w-full"
                  />
                </div>
                <Button 
                  type="submit" 
                  className="w-full" 
                  disabled={!email.trim() || isLoading}
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Sending...
                    </>
                  ) : (
                    <>
                      <Mail className="mr-2 h-4 w-4" />
                      Send Magic Link
                    </>
                  )}
                </Button>
              </form>

              <div className="relative">
                <div className="absolute inset-0 flex items-center">
                  <span className="w-full border-t border-border" />
                </div>
                <div className="relative flex justify-center text-xs uppercase">
                  <span className="bg-card px-2 text-muted-foreground">Or continue with</span>
                </div>
              </div>

              <div className="space-y-2">
                <Button 
                  variant="outline" 
                  className="w-full" 
                  onClick={handleGithubLogin}
                  disabled={isLoading}
                >
                  <Github className="mr-2 h-4 w-4" />
                  GitHub
                </Button>
                
                <Button 
                  variant="outline" 
                  className="w-full" 
                  onClick={handleAnonymousLogin}
                  disabled={guestLoading}
                >
                  {guestLoading ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Signing in...
                    </>
                  ) : (
                    <>
                      <UserX className="mr-2 h-4 w-4" />
                      Continue as Guest
                    </>
                  )}
                </Button>
                <p className="text-xs text-muted-foreground text-center mt-1">
                  If guest login fails, use email magic link above
                </p>
              </div>
            </>
          ) : (
            <div className="text-center space-y-4">
              <div className="rounded-full bg-primary/10 p-3 mx-auto w-fit">
                <Mail className="h-6 w-6 text-primary" />
              </div>
              <div className="space-y-2">
                <h3 className="font-medium">Check your email</h3>
                <p className="text-sm text-muted-foreground">
                  We sent a magic link to <span className="font-medium">{email}</span>
                </p>
              </div>
              <Button 
                variant="outline" 
                onClick={() => setEmailSent(false)}
                className="w-full"
              >
                Back to login
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}