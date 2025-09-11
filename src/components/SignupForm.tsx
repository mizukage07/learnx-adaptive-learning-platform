import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/auth/AuthProvider";
import { useGuestLogin } from "@/auth/useGuestLogin";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { Mail, Github, UserX, Loader2, ArrowRight } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

interface SignupFormProps {
  onShowSignIn: () => void;
}

export function SignupForm({ onShowSignIn }: SignupFormProps) {
  const { signInWithOtp, signInWithGithub, user, loading } = useAuth();
  const { guestLogin, loading: guestLoading } = useGuestLogin();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [emailSent, setEmailSent] = useState(false);
  const navigate = useNavigate();
  const { toast } = useToast();

  // Auto-redirect when a session appears
  useEffect(() => {
    const sub = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        navigate("/create-flashcard", { replace: true });
      }
    });
    return () => sub.data.subscription.unsubscribe();
  }, [navigate]);

  // Fallback redirect for existing sessions
  useEffect(() => {
    if (user && !loading) {
      navigate("/create-flashcard", { replace: true });
    }
  }, [user, loading, navigate]);

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    
    setIsLoading(true);
    try {
      if (password.trim()) {
        // Full signup with password
        const redirectUrl = `${window.location.origin}/`;
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: redirectUrl
          }
        });
        
        if (error) throw error;
        
        setEmailSent(true);
        toast({
          title: "Account created!",
          description: "Check your email to verify your account.",
        });
      } else {
        // Magic link only
        await signInWithOtp(email);
        setEmailSent(true);
        toast({
          title: "Magic link sent!",
          description: "Check your email for the login link.",
        });
      }
    } catch (error) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to create account",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleGithubSignup = async () => {
    setIsLoading(true);
    try {
      await signInWithGithub();
    } catch (error) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to sign up with GitHub",
        variant: "destructive",
      });
      setIsLoading(false);
    }
  };

  const handleGuestSignup = async () => {
    const res = await guestLogin();
    if (res.ok) {
      toast({
        title: "Welcome, guest!",
        description: "You can start learning without creating an account.",
      });
      navigate("/create-flashcard", { replace: true });
      return;
    }
    
    // Friendly error messages per cause
    if (res.reason === "disabled") {
      toast({
        title: "Guest access unavailable",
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
      description: res.message || "Unable to continue as guest.",
      variant: "destructive",
    });
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-8">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="w-full max-w-md mx-auto">
      {!emailSent ? (
        <div className="space-y-6">
          <form onSubmit={handleSignup} className="space-y-4">
            <div className="space-y-3">
              <Input
                type="email"
                placeholder="Your email address"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={isLoading}
                className="w-full h-12 text-base"
                required
              />
              <Input
                type="password"
                placeholder="Choose a password (optional)"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={isLoading}
                className="w-full h-12 text-base"
              />
            </div>
            <Button 
              type="submit" 
              size="lg"
              className="w-full bg-gradient-to-r from-brand-purple to-brand-pink hover:from-brand-purple/90 hover:to-brand-pink/90 text-white h-12 text-base font-semibold rounded-full transition-all duration-200 hover:scale-105 shadow-lg hover:shadow-xl" 
              disabled={!email.trim() || isLoading}
            >
              {isLoading ? (
                <>
                  <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                  Creating account...
                </>
              ) : (
                <>
                  Create Account
                  <ArrowRight className="ml-2 h-5 w-5" />
                </>
              )}
            </Button>
          </form>

          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t border-border" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-background px-2 text-muted-foreground">Or continue with</span>
            </div>
          </div>

          <div className="space-y-3">
            <Button 
              variant="outline" 
              className="w-full h-12" 
              onClick={handleGithubSignup}
              disabled={isLoading}
            >
              <Github className="mr-2 h-5 w-5" />
              Sign up with GitHub
            </Button>
            
            <Button 
              variant="outline" 
              className="w-full h-12" 
              onClick={handleGuestSignup}
              disabled={guestLoading}
            >
              {guestLoading ? (
                <>
                  <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                  Getting started...
                </>
              ) : (
                <>
                  <UserX className="mr-2 h-5 w-5" />
                  Try as Guest
                </>
              )}
            </Button>
          </div>

          <div className="text-center">
            <button
              onClick={onShowSignIn}
              className="text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              Already have an account? <span className="font-medium text-primary">Sign in</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="text-center space-y-4 p-6 bg-card rounded-lg border">
          <div className="rounded-full bg-primary/10 p-3 mx-auto w-fit">
            <Mail className="h-6 w-6 text-primary" />
          </div>
          <div className="space-y-2">
            <h3 className="font-medium text-lg">Check your email</h3>
            <p className="text-sm text-muted-foreground">
              We sent a {password ? 'verification link' : 'magic link'} to <span className="font-medium">{email}</span>
            </p>
          </div>
          <Button 
            variant="outline" 
            onClick={() => setEmailSent(false)}
            className="w-full"
          >
            Back to signup
          </Button>
        </div>
      )}
    </div>
  );
}