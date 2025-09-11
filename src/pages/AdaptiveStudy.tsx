import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/auth/AuthProvider";
import { normalizeFnResponse } from "@/lib/normalizeFnResponse";
import { Loader2, Brain, CheckCircle, XCircle, ArrowLeft } from "lucide-react";

type Question = {
  id: string;
  difficulty: string;
  qtype: string;
  prompt: string;
  choices: string[] | null;
  answer_key: any;
  concept_tags: string[];
  grounding: any;
  model_item_id: string;
};

type GradeResult = {
  verdict: "correct" | "incorrect" | "partially_correct";
  feedback_brief: string;
  correct_answer: any;
  review_recommendation: {
    chapter: string;
    section: string;
    page: string | null;
  };
};

export default function AdaptiveStudy() {
  const { materialId } = useParams<{ materialId: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { user, session } = useAuth();
  
  const [material, setMaterial] = useState<any>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [userResponse, setUserResponse] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [isGrading, setIsGrading] = useState(false);
  const [lastGrade, setLastGrade] = useState<GradeResult | null>(null);
  const [showResult, setShowResult] = useState(false);
  const [sessionStats, setSessionStats] = useState({ correct: 0, total: 0 });

  useEffect(() => {
    if (materialId) {
      loadMaterial();
      generateQuestions();
    }
  }, [materialId]);

  const loadMaterial = async () => {
    const { data, error } = await supabase
      .from("materials")
      .select("*")
      .eq("id", materialId)
      .single();
    
    if (error) {
      toast({
        title: "Error",
        description: "Failed to load material",
        variant: "destructive",
      });
      navigate("/library");
      return;
    }
    
    setMaterial(data);
  };

  const generateQuestions = async () => {
    if (!session) {
      toast({
        title: "Authentication Required",
        description: "Please sign in to generate questions",
        variant: "destructive",
      });
      navigate("/login");
      return;
    }

    // Check if material has chunks before generating
    console.log('Checking for material chunks...', { materialId });
    const { count: chunkCount } = await supabase
      .from('material_chunks')
      .select('*', { count: 'exact', head: true })
      .eq('material_id', materialId);

    console.log('Chunk count:', chunkCount);

    if ((chunkCount ?? 0) === 0) {
      console.log('No chunks found, redirecting to library');
      toast({
        title: "Material Not Processed",
        description: "Please process the material first before generating questions.",
        variant: "destructive",
      });
      navigate("/library");
      return;
    }

    setIsGenerating(true);
    try {
      console.log('Invoking generate-flashcards function...', { materialId });
      const { data, error } = await supabase.functions.invoke('generate-flashcards', {
        body: {
          materialId,
          num_questions: 5,
        }
      });

      console.log('Function invoke result:', { data, error });
      const payload = normalizeFnResponse<any>(data, error);

      // Check for function-level errors
      if (payload?.error) {
        throw new Error(payload.error);
      }

      console.log('Generated questions payload:', payload);
      
      if (payload?.questions && Array.isArray(payload.questions) && payload.questions.length > 0) {
        setQuestions(payload.questions);
        toast({
          title: "Questions Generated",
          description: `Generated ${payload.questions.length} adaptive questions`,
        });
      } else {
        throw new Error('No questions were generated from the material content');
      }
    } catch (error) {
      console.error('Failed to generate questions:', error);
      toast({
        title: "Question Generation Failed",
        description: error instanceof Error ? error.message : "Failed to generate questions. Please ensure the material is processed.",
        variant: "destructive",
      });
      // Navigate back to library on failure
      navigate("/library");
    } finally {
      setIsGenerating(false);
    }
  };

  const submitAnswer = async () => {
    if (!userResponse.trim()) return;
    
    if (!session) {
      toast({
        title: "Authentication Required",
        description: "Please sign in to submit answers",
        variant: "destructive",
      });
      navigate("/login");
      return;
    }
    
    setIsGrading(true);
    try {
      const currentQuestion = questions[currentQuestionIndex];
      const { data: gradeData, error: gradeErr } = await supabase.functions.invoke('grade-response', {
        body: {
          questionId: currentQuestion.id,
          studentResponse: userResponse
        }
      });

      const gradeResult = normalizeFnResponse<any>(gradeData, gradeErr);

      console.log('Grade result:', gradeResult);
      
      // Handle both direct grade object and nested structure  
      const grade = gradeResult.grade || gradeResult;
      setLastGrade(grade);
      setShowResult(true);
      
      // Update session stats
      const isCorrect = grade.verdict === "correct";
      setSessionStats(prev => ({
        correct: prev.correct + (isCorrect ? 1 : 0),
        total: prev.total + 1
      }));

      toast({
        title: isCorrect ? "Correct!" : "Incorrect",
        description: grade.feedback_brief,
        variant: isCorrect ? "default" : "destructive",
      });
    } catch (error) {
      console.error('Failed to grade response:', error);
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to grade response",
        variant: "destructive",
      });
    } finally {
      setIsGrading(false);
    }
  };

  const nextQuestion = () => {
    if (currentQuestionIndex < questions.length - 1) {
      setCurrentQuestionIndex(prev => prev + 1);
      setUserResponse("");
      setShowResult(false);
      setLastGrade(null);
    } else {
      // Session complete
      toast({
        title: "Session Complete!",
        description: `You got ${sessionStats.correct + (lastGrade?.verdict === "correct" ? 1 : 0)} out of ${sessionStats.total + 1} questions correct.`,
      });
      navigate("/library");
    }
  };

  const currentQuestion = questions[currentQuestionIndex];
  const progress = questions.length > 0 ? ((currentQuestionIndex + 1) / questions.length) * 100 : 0;

  if (isGenerating) {
    return (
      <div className="container mx-auto p-6">
        <div className="flex items-center justify-center min-h-[400px]">
          <div className="text-center">
            <Loader2 className="h-8 w-8 animate-spin mx-auto mb-4" />
            <h2 className="text-lg font-medium mb-2">Generating Adaptive Questions</h2>
            <p className="text-muted-foreground">AI is analyzing your material...</p>
          </div>
        </div>
      </div>
    );
  }

  if (!currentQuestion) {
    return (
      <div className="container mx-auto p-6">
        <Button onClick={() => navigate("/library")} variant="ghost" className="mb-6">
          <ArrowLeft className="h-4 w-4 mr-2" />
          Back to Library
        </Button>
        <div className="text-center">
          <p>No questions available. Please try again.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto p-6 max-w-4xl">
      <div className="mb-6">
        <Button onClick={() => navigate("/library")} variant="ghost" className="mb-4">
          <ArrowLeft className="h-4 w-4 mr-2" />
          Back to Library
        </Button>
        
        <div className="flex items-center justify-between mb-4">
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Brain className="h-6 w-6" />
            Adaptive Study Session
          </h1>
          <div className="text-sm text-muted-foreground">
            {sessionStats.correct}/{sessionStats.total} correct
          </div>
        </div>
        
        <div className="space-y-2">
          <div className="flex justify-between text-sm">
            <span>Question {currentQuestionIndex + 1} of {questions.length}</span>
            <span>Difficulty Level {currentQuestion.difficulty}</span>
          </div>
          <Progress value={progress} className="w-full" />
        </div>
      </div>

      <Card className="mb-6">
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="text-lg">
              {currentQuestion.qtype.replace('_', ' ').replace(/\b\w/g, l => l.toUpperCase())}
            </CardTitle>
            <Badge variant="outline">
              Level {currentQuestion.difficulty}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-base leading-relaxed">{currentQuestion.prompt}</p>
          
          {currentQuestion.concept_tags.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {currentQuestion.concept_tags.map((tag, index) => (
                <Badge key={index} variant="secondary" className="text-xs">
                  {tag}
                </Badge>
              ))}
            </div>
          )}

          {!showResult && (
            <div className="space-y-4">
              {currentQuestion.qtype === "multiple_choice" && currentQuestion.choices ? (
                <RadioGroup value={userResponse} onValueChange={setUserResponse}>
                  {currentQuestion.choices.map((choice, index) => (
                    <div key={index} className="flex items-center space-x-2">
                      <RadioGroupItem value={choice} id={`choice-${index}`} />
                      <Label htmlFor={`choice-${index}`} className="cursor-pointer">
                        {choice}
                      </Label>
                    </div>
                  ))}
                </RadioGroup>
              ) : currentQuestion.qtype === "true_false" ? (
                <RadioGroup value={userResponse} onValueChange={setUserResponse}>
                  <div className="flex items-center space-x-2">
                    <RadioGroupItem value="true" id="true" />
                    <Label htmlFor="true" className="cursor-pointer">True</Label>
                  </div>
                  <div className="flex items-center space-x-2">
                    <RadioGroupItem value="false" id="false" />
                    <Label htmlFor="false" className="cursor-pointer">False</Label>
                  </div>
                </RadioGroup>
              ) : currentQuestion.qtype === "numeric" ? (
                <Input
                  type="number"
                  placeholder="Enter your numeric answer"
                  value={userResponse}
                  onChange={(e) => setUserResponse(e.target.value)}
                />
              ) : (
                <Textarea
                  placeholder="Type your answer here..."
                  value={userResponse}
                  onChange={(e) => setUserResponse(e.target.value)}
                  rows={3}
                />
              )}

              <Button 
                onClick={submitAnswer} 
                disabled={!userResponse.trim() || isGrading}
                className="w-full"
              >
                {isGrading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Grading...
                  </>
                ) : (
                  "Submit Answer"
                )}
              </Button>
            </div>
          )}

          {showResult && lastGrade && (
            <div className="space-y-4 p-4 bg-muted rounded-lg">
              <div className="flex items-center gap-2">
                {lastGrade.verdict === "correct" ? (
                  <CheckCircle className="h-5 w-5 text-green-600" />
                ) : (
                  <XCircle className="h-5 w-5 text-red-600" />
                )}
                <span className="font-medium capitalize">{lastGrade.verdict.replace('_', ' ')}</span>
              </div>
              
              <p className="text-sm">{lastGrade.feedback_brief}</p>
              
              {lastGrade.verdict !== "correct" && (
                <div className="space-y-2">
                  <p className="text-sm font-medium">Correct Answer:</p>
                  <p className="text-sm bg-background p-2 rounded">
                    {typeof lastGrade.correct_answer === 'object' 
                      ? JSON.stringify(lastGrade.correct_answer)
                      : String(lastGrade.correct_answer)
                    }
                  </p>
                  
                  {lastGrade.review_recommendation && (
                    <div className="text-xs text-muted-foreground">
                      Review: Chapter {lastGrade.review_recommendation.chapter}, 
                      Section {lastGrade.review_recommendation.section}
                      {lastGrade.review_recommendation.page && `, Page ${lastGrade.review_recommendation.page}`}
                    </div>
                  )}
                </div>
              )}

              <Button onClick={nextQuestion} className="w-full">
                {currentQuestionIndex < questions.length - 1 ? "Next Question" : "Complete Session"}
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}