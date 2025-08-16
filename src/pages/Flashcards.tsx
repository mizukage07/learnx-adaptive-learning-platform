import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { BookOpen, Upload, Library, BarChart3, Settings, Plus, Edit, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";

interface Flashcard {
  id: string;
  subject: string;
  question: string;
  answer: string;
  difficulty: string;
  createdAt: string;
}

const Flashcards = () => {
  const navigate = useNavigate();
  const [flashcards, setFlashcards] = useState<Flashcard[]>([]);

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
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {flashcards.map((flashcard) => (
                <Card key={flashcard.id} className="p-6 bg-card border-border hover:shadow-lg transition-shadow">
                  <div className="space-y-4">
                    <div className="flex justify-between items-start">
                      <Badge className={getDifficultyColor(flashcard.difficulty)}>
                        {flashcard.difficulty}
                      </Badge>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleDeleteFlashcard(flashcard.id)}
                        className="text-muted-foreground hover:text-destructive"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>

                    <div>
                      <h3 className="font-semibold text-foreground mb-1 capitalize">{flashcard.subject}</h3>
                      <p className="text-sm text-muted-foreground">
                        Created {new Date(flashcard.createdAt).toLocaleDateString()}
                      </p>
                    </div>

                    <div className="space-y-3">
                      <div>
                        <p className="text-sm font-medium text-foreground mb-1">Question:</p>
                        <p className="text-sm text-muted-foreground line-clamp-3">{flashcard.question}</p>
                      </div>
                      <div>
                        <p className="text-sm font-medium text-foreground mb-1">Answer:</p>
                        <p className="text-sm text-muted-foreground line-clamp-3">{flashcard.answer}</p>
                      </div>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Flashcards;