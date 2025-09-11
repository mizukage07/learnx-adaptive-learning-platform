import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/auth/AuthProvider";
import { useGuestLogin } from "@/auth/useGuestLogin";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { 
  Dialog, 
  DialogContent, 
  DialogDescription, 
  DialogHeader, 
  DialogTitle 
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { Mail, Github, UserX, Loader2, GraduationCap } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

interface SignInDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onShowSignUp?: () => void;
}

export function SignInDialog({ open, onOpenChange, onShowSignUp }: SignInDialogProps) {
  const { signInWithOtp, signInWithGithub, user, loading } = useAuth();
  const { guestLogin, loading: guestLoading } = useGuestLogin();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [emailSent, setEmailSent] = useState(false);
  const navigate = useNavigate();
  const { toast } = useToast();

  // Auto-redirect when a session appears and close dialog
  useEffect(() => {
    const sub = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        onOpenChange(false);
        navigate("/create-flashcard", { replace: true });
      }
    });
    return () => sub.data.subscription.unsubscribe();
  }, [navigate, onOpenChange]);

  // Fallback redirect for existing sessions
  useEffect(() => {
    if (user && !loading) {
      onOpenChange(false);
      navigate("/create-flashcard", { replace: true });
    }
  }, [user, loading, navigate, onOpenChange]);

  // Reset form state when dialog closes
  useEffect(() => {
    if (!open) {
      setEmailSent(false);
      setEmail("");
      setPassword("");
    }
  }, [open]);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    
    setIsLoading(true);
    try {
      if (password.trim()) {
        // Regular email/password signin
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password
        });
        
        if (error) throw error;
      } else {
        // Magic link signin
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
        description: error instanceof Error ? error.message : "Failed to sign in",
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

  const handleGuestLogin = async () => {
    const res = await guestLogin();
    if (res.ok) {
      toast({
        title: "Signed in as guest",
        description: "You can study without creating an account.",
      });
      onOpenChange(false);
      navigate("/create-flashcard", { replace: true });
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
    return null; // Let the dialog handle loading states
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-full max-w-md">
        <DialogHeader className="text-center space-y-2">
          <div className="flex justify-center">
            <GraduationCap className="h-12 w-12 text-primary" />
          </div>
          <DialogTitle className="text-2xl font-bold">Welcome Back</DialogTitle>
          <DialogDescription>
            Sign in to access your adaptive study materials
          </DialogDescription>
        </DialogHeader>
        
        <div className="space-y-4">
          {!emailSent ? (
            <>
              <form onSubmit={handleSignIn} className="space-y-3">
                <div className="space-y-2">
                  <Input
                    type="email"
                    placeholder="Your email address"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    disabled={isLoading}
                    className="w-full"
                    required
                  />
                  <Input
                    type="password"
                    placeholder="Password (optional for magic link)"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={isLoading}
                    className="w-full"
                  />
                </div>
                <Button 
                  type="submit" 
                  className="w-full bg-gradient-to-r from-brand-purple to-brand-pink hover:from-brand-purple/90 hover:to-brand-pink/90" 
                  disabled={!email.trim() || isLoading}
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Signing in...
                    </>
                  ) : (
                    <>
                      <Mail className="mr-2 h-4 w-4" />
                      {password ? 'Sign In' : 'Send Magic Link'}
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
                  onClick={handleGuestLogin}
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
              </div>

              {onShowSignUp && (
                <div className="text-center">
                  <button
                    onClick={() => {
                      onOpenChange(false);
                      onShowSignUp();
                    }}
                    className="text-sm text-muted-foreground hover:text-foreground transition-colors"
                  >
                    Don't have an account? <span className="font-medium text-primary">Sign up</span>
                  </button>
                </div>
              )}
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
        </div>
      </DialogContent>
    </Dialog>
  );
}