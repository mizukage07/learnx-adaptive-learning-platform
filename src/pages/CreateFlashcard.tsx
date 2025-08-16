import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Trash2, Save, BookOpen, Upload, Library, BarChart3, Settings, Plus } from "lucide-react";
import { cn } from "@/lib/utils";

const CreateFlashcard = () => {
  const navigate = useNavigate();
  const [selectedDifficulty, setSelectedDifficulty] = useState<string>("Easy");
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [subject, setSubject] = useState("");

  const difficultyLevels = ["Easy", "Medium", "Hard"];

  const sidebarItems = [
    { icon: BookOpen, label: "Flashcards", href: "/flashcards" },
    { icon: Plus, label: "Create Flashcard", href: "/create-flashcard", active: true },
    { icon: Upload, label: "Upload Material", href: "/upload" },
    { icon: Library, label: "Library", href: "/library" },
    { icon: BarChart3, label: "Progress", href: "/progress" },
    { icon: Settings, label: "Settings", href: "/settings" },
  ];

  const handleClearAll = () => {
    setQuestion("");
    setAnswer("");
    setSubject("");
    setSelectedDifficulty("Easy");
  };

  const handleSaveFlashcard = () => {
    if (!question.trim() || !answer.trim()) return;
    
    const newFlashcard = {
      id: Date.now().toString(),
      subject: subject || "Other",
      question: question.trim(),
      answer: answer.trim(),
      difficulty: selectedDifficulty,
      createdAt: new Date().toISOString(),
    };

    const existingFlashcards = JSON.parse(localStorage.getItem("flashcards") || "[]");
    const updatedFlashcards = [...existingFlashcards, newFlashcard];
    localStorage.setItem("flashcards", JSON.stringify(updatedFlashcards));

    // Clear form and navigate to flashcards page
    handleClearAll();
    navigate("/flashcards");
  };

  return (
    <div className="min-h-screen bg-background flex">
      {/* Sidebar */}
      <div className="w-64 bg-sidebar border-r border-sidebar-border p-4">
        <div 
          className="flex items-center space-x-2 mb-8 cursor-pointer hover:opacity-80 transition-opacity duration-200"
          onClick={() => navigate("/")}
        >
          <div className="w-8 h-8 bg-gradient-to-r from-brand-purple to-brand-pink rounded-lg flex items-center justify-center">
            <span className="text-white font-bold text-sm">FL</span>
          </div>
          <span className="text-sidebar-foreground font-semibold text-xl">FlashLearn</span>
        </div>

        <nav className="space-y-2">
          {sidebarItems.map((item) => (
            <a
              key={item.label}
              href={item.href}
              className={cn(
                "flex items-center space-x-3 px-3 py-2 rounded-lg transition-colors duration-200",
                item.active
                  ? "bg-brand-purple text-white"
                  : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
              )}
            >
              <item.icon className="h-5 w-5" />
              <span>{item.label}</span>
            </a>
          ))}
        </nav>
      </div>

      {/* Main Content */}
      <div className="flex-1 p-8">
        <div className="max-w-4xl mx-auto space-y-8">
          <div>
            <h1 className="text-3xl font-bold text-foreground mb-2">Create Flashcard</h1>
            <p className="text-muted-foreground">Create custom flashcards for your study sessions</p>
          </div>

          {/* Flashcard Creation Form */}
          <Card className="p-6 bg-card border-border">
            <div className="space-y-6">
              {/* Subject and Difficulty */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label className="text-sm font-medium text-foreground">Subject</label>
                  <Select value={subject} onValueChange={setSubject}>
                    <SelectTrigger className="bg-input border-border">
                      <SelectValue placeholder="Select a subject" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="mathematics">Mathematics</SelectItem>
                      <SelectItem value="science">Science</SelectItem>
                      <SelectItem value="history">History</SelectItem>
                      <SelectItem value="language">Language</SelectItem>
                      <SelectItem value="other">Other</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium text-foreground">Difficulty Level</label>
                  <div className="flex space-x-2">
                    {difficultyLevels.map((level) => (
                      <Button
                        key={level}
                        variant={selectedDifficulty === level ? "default" : "outline"}
                        size="sm"
                        onClick={() => setSelectedDifficulty(level)}
                        className={cn(
                          selectedDifficulty === level
                            ? "bg-brand-purple hover:bg-brand-purple/90 text-white"
                            : "border-border hover:bg-accent"
                        )}
                      >
                        {level}
                      </Button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Question */}
              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground">
                  Question <span className="text-red-500">*</span>
                </label>
                <Textarea
                  placeholder="Enter your question here..."
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  className="min-h-[120px] bg-input border-border placeholder:text-muted-foreground"
                />
              </div>

              {/* Answer */}
              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground">
                  Answer <span className="text-red-500">*</span>
                </label>
                <Textarea
                  placeholder="Enter the correct answer here..."
                  value={answer}
                  onChange={(e) => setAnswer(e.target.value)}
                  className="min-h-[120px] bg-input border-border placeholder:text-muted-foreground"
                />
              </div>

              {/* Action Buttons */}
              <div className="flex justify-between pt-4">
                <Button
                  variant="outline"
                  onClick={handleClearAll}
                  className="border-border hover:bg-accent"
                >
                  <Trash2 className="h-4 w-4 mr-2" />
                  Clear All
                </Button>
                <Button
                  onClick={handleSaveFlashcard}
                  disabled={!question.trim() || !answer.trim()}
                  className="bg-brand-purple hover:bg-brand-purple/90 text-white"
                >
                  <Save className="h-4 w-4 mr-2" />
                  Save Flashcard
                </Button>
              </div>
            </div>
          </Card>

          {/* Tips Section */}
          <Card className="p-6 bg-card border-border">
            <h3 className="text-lg font-semibold text-foreground mb-4">Tips for Creating Effective Flashcards</h3>
            <ul className="space-y-2 text-muted-foreground">
              <li className="flex items-start space-x-2">
                <div className="w-2 h-2 bg-brand-purple rounded-full mt-2"></div>
                <span>Keep questions clear and concise</span>
              </li>
              <li className="flex items-start space-x-2">
                <div className="w-2 h-2 bg-brand-purple rounded-full mt-2"></div>
                <span>Use specific, factual answers</span>
              </li>
              <li className="flex items-start space-x-2">
                <div className="w-2 h-2 bg-brand-purple rounded-full mt-2"></div>
                <span>Include context when necessary</span>
              </li>
              <li className="flex items-start space-x-2">
                <div className="w-2 h-2 bg-brand-purple rounded-full mt-2"></div>
                <span>Test one concept per card</span>
              </li>
              <li className="flex items-start space-x-2">
                <div className="w-2 h-2 bg-brand-purple rounded-full mt-2"></div>
                <span>Use your own words when possible</span>
              </li>
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
};

export default CreateFlashcard;