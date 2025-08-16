import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface FlipCardProps {
  question: string;
  answer: string;
  subject: string;
  onSubmitAnswer: (userAnswer: string) => void;
  onNextCard: () => void;
}

export const FlipCard: React.FC<FlipCardProps> = ({ 
  question, 
  answer, 
  subject, 
  onSubmitAnswer,
  onNextCard
}) => {
  const [isFlipped, setIsFlipped] = useState(false);
  const [userAnswer, setUserAnswer] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmitAnswer(userAnswer);
    setIsFlipped(true);
  };

  const handleReset = () => {
    setIsFlipped(false);
    setUserAnswer("");
  };

  return (
    <div className="flip-card-container">
      <div className={cn(
        "flip-card-inner",
        isFlipped && "flip-card-flipped"
      )}>
        {/* Front of card */}
        <Card className="flip-card-front absolute w-full h-full p-8 flex flex-col justify-between">
          <div className="space-y-6">
            <div className="text-center">
              <h3 className="text-sm font-medium text-muted-foreground uppercase tracking-wider mb-2">
                {subject}
              </h3>
              <h2 className="text-xl font-semibold text-foreground">
                {question}
              </h2>
            </div>
            
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="text-sm font-medium text-foreground mb-2 block">
                  Your Answer:
                </label>
                <Input
                  value={userAnswer}
                  onChange={(e) => setUserAnswer(e.target.value)}
                  placeholder="Type your answer here..."
                  className="w-full"
                  required
                />
              </div>
              
              <Button 
                type="submit" 
                className="w-full bg-primary hover:bg-primary/90"
              >
                Submit Answer
              </Button>
            </form>
          </div>
        </Card>

        {/* Back of card */}
        <Card className="flip-card-back absolute w-full h-full p-8 flex flex-col justify-between">
          <div className="space-y-6">
            <div className="text-center">
              <h3 className="text-sm font-medium text-muted-foreground uppercase tracking-wider mb-2">
                Correct Answer
              </h3>
              <h2 className="text-xl font-semibold text-foreground mb-4">
                {answer}
              </h2>
            </div>
            
            <div className="space-y-4">
              <div className="p-4 rounded-lg bg-muted/50">
                <p className="text-sm text-muted-foreground mb-1">Your Answer:</p>
                <p className="text-foreground">{userAnswer}</p>
              </div>
              
              <div className="flex gap-3">
                <Button 
                  variant="outline" 
                  onClick={handleReset}
                  className="flex-1"
                >
                  Try Again
                </Button>
                <Button 
                  variant="default"
                  onClick={onNextCard}
                  className="flex-1 bg-primary hover:bg-primary/90"
                >
                  Next Card
                </Button>
              </div>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
};