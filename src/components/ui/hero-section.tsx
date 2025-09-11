import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { SignupForm } from "@/components/SignupForm";
import { SignInDialog } from "@/components/SignInDialog";

export function HeroSection() {
  const [showSignInDialog, setShowSignInDialog] = useState(false);

  return (
    <section className="flex flex-col items-center justify-center min-h-[80vh] px-6 text-center">
      <div className="max-w-4xl mx-auto space-y-8">
        <h1 className="text-4xl md:text-6xl lg:text-7xl font-bold leading-tight">
          <span className="text-foreground">Master </span>
          <span className="bg-gradient-to-r from-brand-purple to-brand-pink bg-clip-text text-transparent">
            Subjects
          </span>
          <span className="text-foreground">.</span>
          <br />
          <span className="text-foreground">One </span>
          <span className="bg-gradient-to-r from-brand-purple to-brand-pink bg-clip-text text-transparent">
            Question
          </span>
          <span className="text-foreground"> at a </span>
          <span className="bg-gradient-to-r from-brand-purple to-brand-pink bg-clip-text text-transparent">
            Time
          </span>
          <span className="text-foreground">.</span>
        </h1>
        
        <p className="text-lg md:text-xl text-muted-foreground max-w-2xl mx-auto leading-relaxed">
          Our adaptive flashcard system increases question complexity as you learn,
          helping you achieve deeper understanding of any subject.
        </p>
        
        <div className="pt-6">
          <SignupForm onShowSignIn={() => setShowSignInDialog(true)} />
        </div>
      </div>
      
      <div className="absolute bottom-8 left-1/2 transform -translate-x-1/2 flex flex-col items-center space-y-2">
        <span className="text-muted-foreground text-sm">Scroll to learn more</span>
        <ChevronDown className="h-4 w-4 text-muted-foreground animate-bounce" />
      </div>
      
      {showSignInDialog && (
        <SignInDialog 
          open={showSignInDialog} 
          onOpenChange={setShowSignInDialog} 
        />
      )}
    </section>
  );
}