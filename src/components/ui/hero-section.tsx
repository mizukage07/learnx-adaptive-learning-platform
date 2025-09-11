import { useState } from "react";
import { ChevronDown, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { SignupForm } from "@/components/SignupForm";
import { SignInDialog } from "@/components/SignInDialog";

export function HeroSection() {
  const [showSignInDialog, setShowSignInDialog] = useState(false);
  const [showSignupModal, setShowSignupModal] = useState(false);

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
          <Button 
            size="lg"
            onClick={() => setShowSignupModal(true)}
            className="bg-gradient-to-r from-brand-purple to-brand-pink hover:from-brand-purple/90 hover:to-brand-pink/90 text-white h-14 px-8 text-lg font-semibold rounded-full transition-all duration-200 hover:scale-105 shadow-lg hover:shadow-xl"
          >
            Start Learning
            <ArrowRight className="ml-2 h-5 w-5" />
          </Button>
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
      
      <Dialog open={showSignupModal} onOpenChange={setShowSignupModal}>
        <DialogContent className="w-full max-w-md">
          <DialogHeader>
            <DialogTitle className="text-2xl font-bold text-center">Get Started</DialogTitle>
          </DialogHeader>
          <SignupForm onShowSignIn={() => {
            setShowSignupModal(false);
            setShowSignInDialog(true);
          }} />
        </DialogContent>
      </Dialog>
    </section>
  );
}