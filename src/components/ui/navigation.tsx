import { useState } from "react";
import { cn } from "@/lib/utils";
import { Link, useLocation } from "react-router-dom";
import { FileText, Upload, BookOpen, Plus, Home, LogIn, TestTube, TrendingUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LoginDialog } from "@/components/LoginDialog";

interface NavigationProps {
  className?: string;
}

export function Navigation({ className }: NavigationProps) {
  const location = useLocation();
  const [showLoginDialog, setShowLoginDialog] = useState(false);

  const navItems = [
    { href: "/", label: "Home", icon: Home },
    { href: "/create-flashcard", label: "Create", icon: Plus },
    { href: "/flashcards", label: "Flashcards", icon: FileText },
    { href: "/upload", label: "Upload", icon: Upload },
    { href: "/library", label: "Library", icon: BookOpen },
    { href: "/progress", label: "Progress", icon: TrendingUp },
    { href: "/testing", label: "Testing", icon: TestTube },
  ];

  return (
    <nav className={cn("flex items-center justify-between w-full px-6 py-4 bg-card border-b", className)}>
      <Link to="/" className="flex items-center space-x-2">
        <div className="w-8 h-8 bg-gradient-to-r from-brand-purple to-brand-pink rounded-lg flex items-center justify-center">
          <span className="text-white font-bold text-sm">FL</span>
        </div>
        <span className="text-foreground font-semibold text-xl">FlashLearn</span>
      </Link>
      
      <div className="flex items-center space-x-1">
        {navItems.map(({ href, label, icon: Icon }) => {
          const isActive = location.pathname === href;
          return (
            <Link
              key={href}
              to={href}
              className={cn(
                "flex items-center gap-2 px-3 py-2 rounded-md text-sm font-medium transition-colors",
                isActive 
                  ? "bg-primary text-primary-foreground" 
                  : "text-muted-foreground hover:text-foreground hover:bg-accent"
              )}
            >
              <Icon className="h-4 w-4" />
              <span className="hidden sm:inline">{label}</span>
            </Link>
          );
        })}
        
        <Button
          variant="outline"
          size="sm"
          onClick={() => setShowLoginDialog(true)}
          className="ml-2"
        >
          <LogIn className="h-4 w-4 mr-1" />
          <span className="hidden sm:inline">Sign In</span>
        </Button>
      </div>
      
      {showLoginDialog && (
        <LoginDialog 
          open={showLoginDialog} 
          onOpenChange={setShowLoginDialog} 
        />
      )}
    </nav>
  );
}