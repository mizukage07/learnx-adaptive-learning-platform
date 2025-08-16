import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { FlipCard } from "@/components/ui/flip-card";
import { BookOpen, Upload, Library, BarChart3, Settings, Plus, Edit, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";

interface Flashcard {
  id: string;
  subject: string;
  course?: string;
  question: string;
  answer: string;
  difficulty: string;
  createdAt: string;
}

const Flashcards = () => {
  const navigate = useNavigate();
  const [flashcards, setFlashcards] = useState<Flashcard[]>([]);
  const [currentCardIndex, setCurrentCardIndex] = useState(0);

  const sidebarItems = [
    { icon: BookOpen, label: "Flashcards", href: "/flashcards", active: true },
    { icon: Plus, label: "Create Flashcard", href: "/create-flashcard" },
    { icon: Upload, label: "Upload Material", href: "/upload" },
    { icon: Library, label: "Library", href: "/library" },
    { icon: BarChart3, label: "Progress", href: "/progress" },
    { icon: Settings, label: "Settings", href: "/settings" },
  ];

  useEffect(() => {
    const savedFlashcards = localStorage.getItem("flashcards");
    if (savedFlashcards) {
      setFlashcards(JSON.parse(savedFlashcards));
    }
  }, []);

  const handleDeleteFlashcard = (id: string) => {
    const updatedFlashcards = flashcards.filter(card => card.id !== id);
    setFlashcards(updatedFlashcards);
    localStorage.setItem("flashcards", JSON.stringify(updatedFlashcards));
    // Reset to first card if current card was deleted
    if (currentCardIndex >= updatedFlashcards.length) {
      setCurrentCardIndex(Math.max(0, updatedFlashcards.length - 1));
    }
  };

  const handleEditFlashcard = (id: string) => {
    navigate(`/create-flashcard?edit=${id}`);
  };

  const goToNextCard = () => {
    setCurrentCardIndex((prev) => (prev + 1) % flashcards.length);
  };

  const goToPreviousCard = () => {
    setCurrentCardIndex((prev) => (prev - 1 + flashcards.length) % flashcards.length);
  };

  const getDifficultyColor = (difficulty: string) => {
    switch (difficulty.toLowerCase()) {
      case "easy":
        return "bg-green-100 text-green-800 dark:bg-green-900/20 dark:text-green-400";
      case "medium":
        return "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/20 dark:text-yellow-400";
      case "hard":
        return "bg-red-100 text-red-800 dark:bg-red-900/20 dark:text-red-400";
      default:
        return "bg-gray-100 text-gray-800 dark:bg-gray-900/20 dark:text-gray-400";
    }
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
        <div className="max-w-6xl mx-auto space-y-8">
          <div className="flex justify-between items-center">
            <div>
              <h1 className="text-3xl font-bold text-foreground mb-2">My Flashcards</h1>
              <p className="text-muted-foreground">Review and manage your study cards</p>
            </div>
            <Button
              onClick={() => navigate("/create-flashcard")}
              className="bg-brand-purple hover:bg-brand-purple/90 text-white"
            >
              <Plus className="h-4 w-4 mr-2" />
              Create New
            </Button>
          </div>

          {flashcards.length === 0 ? (
            <Card className="p-12 text-center bg-card border-border">
              <BookOpen className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
              <h3 className="text-lg font-semibold text-foreground mb-2">No flashcards yet</h3>
              <p className="text-muted-foreground mb-6">Create your first flashcard to start studying</p>
              <Button
                onClick={() => navigate("/create-flashcard")}
                className="bg-brand-purple hover:bg-brand-purple/90 text-white"
              >
                <Plus className="h-4 w-4 mr-2" />
                Create Flashcard
              </Button>
            </Card>
          ) : (
            <div className="space-y-6">
              {/* Card counter */}
              <div className="text-center">
                <p className="text-sm text-muted-foreground">
                  Card {currentCardIndex + 1} of {flashcards.length}
                </p>
              </div>

              {/* Current flashcard */}
              <div className="max-w-2xl mx-auto">
                <FlipCard
                  key={flashcards[currentCardIndex].id}
                  question={flashcards[currentCardIndex].question}
                  answer={flashcards[currentCardIndex].answer}
                  subject={flashcards[currentCardIndex].subject}
                  course={flashcards[currentCardIndex].course}
                  difficulty={flashcards[currentCardIndex].difficulty}
                  flashcardId={flashcards[currentCardIndex].id}
                  onSubmitAnswer={(userAnswer) => {
                    console.log("User answered:", userAnswer);
                    // TODO: Implement difficulty tracking logic
                  }}
                  onNextCard={goToNextCard}
                  onEdit={handleEditFlashcard}
                  onDelete={handleDeleteFlashcard}
                />
              </div>

              {/* Navigation buttons */}
              <div className="flex justify-center gap-4">
                <Button
                  variant="outline"
                  onClick={goToPreviousCard}
                  disabled={flashcards.length <= 1}
                >
                  Previous
                </Button>
                <Button
                  variant="outline"
                  onClick={goToNextCard}
                  disabled={flashcards.length <= 1}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Flashcards;