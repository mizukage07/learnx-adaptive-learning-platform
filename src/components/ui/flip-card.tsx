import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Edit, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";

interface FlipCardProps {
  question: string;
  answer: string;
  subject: string;
  course?: string;
  difficulty?: string;
  flashcardId: string;
  onSubmitAnswer: (userAnswer: string) => void;
  onNextCard: () => void;
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
  onDifficultyChange?: (id: string, difficulty: string) => void;
}

export const FlipCard: React.FC<FlipCardProps> = ({ 
  question, 
  answer, 
  subject, 
  course,
  difficulty = "Medium",
  flashcardId,
  onSubmitAnswer,
  onNextCard,
  onEdit,
  onDelete,
  onDifficultyChange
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
              <div className="flex items-center justify-center gap-2 mb-2">
                <h3 className="text-sm font-medium text-muted-foreground uppercase tracking-wider">
                  {subject}
                </h3>
                {course && (
                  <>
                    <span className="text-muted-foreground">•</span>
                    <span className="text-sm text-muted-foreground">{course}</span>
                  </>
                )}
              </div>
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
                  data-testid="input-answer"
                  required
                />
              </div>
              
              <Button 
                type="submit" 
                className="w-full bg-primary hover:bg-primary/90"
                data-testid="button-submit-answer"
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
              <div className="flex items-center justify-center gap-2 mb-2">
                <h3 className="text-sm font-medium text-muted-foreground uppercase tracking-wider">
                  Correct Answer
                </h3>
                <Badge variant={difficulty === "Easy" ? "secondary" : difficulty === "Hard" ? "destructive" : "default"}>
                  {difficulty}
                </Badge>
              </div>
              <h2 className="text-xl font-semibold text-foreground mb-4">
                {answer}
              </h2>
            </div>
            
            <div className="space-y-4">
              <div className="p-4 rounded-lg bg-muted/50">
                <p className="text-sm text-muted-foreground mb-1">Your Answer:</p>
                <p className="text-foreground">{userAnswer}</p>
              </div>
              
              {onDifficultyChange && (
                <div>
                  <label className="text-sm font-medium text-foreground mb-2 block">
                    Difficulty Level:
                  </label>
                  <Select 
                    value={difficulty} 
                    onValueChange={(value) => onDifficultyChange(flashcardId, value)}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Select difficulty" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Easy">Easy</SelectItem>
                      <SelectItem value="Medium">Medium</SelectItem>
                      <SelectItem value="Hard">Hard</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}
              
              <div className="flex gap-2">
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
            
            {/* Edit and Delete buttons positioned at bottom left */}
            <div className="absolute bottom-4 left-4 flex gap-1">
              <Button 
                variant="outline"
                size="sm"
                onClick={() => onEdit(flashcardId)}
              >
                <Edit className="h-3 w-3" />
              </Button>
              <Button 
                variant="destructive"
                size="sm"
                onClick={() => onDelete(flashcardId)}
              >
                <Trash2 className="h-3 w-3" />
              </Button>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
};