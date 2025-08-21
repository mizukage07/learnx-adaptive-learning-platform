import { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { FlipCard } from "@/components/ui/flip-card";
import { BookOpen, Upload, Library, BarChart3, Settings, Plus, Edit, Trash2, Filter, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/components/ui/use-toast";

interface Flashcard {
  id: string;
  subject: string;
  course?: string;
  question: string;
  answer: string;
  difficulty: string;
  created_at: string;
  material_id?: string;
  materials?: {
    id: string;
    title: string;
  };
}

const Flashcards = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [flashcards, setFlashcards] = useState<Flashcard[]>([]);
  const [currentCardIndex, setCurrentCardIndex] = useState(0);
  const [selectedSubject, setSelectedSubject] = useState<string>("all");
  const [selectedCourse, setSelectedCourse] = useState<string>("all");
  const [isLoading, setIsLoading] = useState(true);

  const sidebarItems = [
    { icon: BookOpen, label: "Flashcards", href: "/flashcards", active: true },
    { icon: Plus, label: "Create Flashcard", href: "/create-flashcard" },
    { icon: Upload, label: "Upload Material", href: "/upload" },
    { icon: Library, label: "Library", href: "/library" },
    { icon: BarChart3, label: "Progress", href: "/progress" },
    { icon: Settings, label: "Settings", href: "/settings" },
  ];

  // Get unique subjects and courses from flashcards
  const uniqueSubjects = useMemo(() => {
    const subjects = Array.from(new Set(flashcards.map(card => card.subject)));
    return subjects.sort();
  }, [flashcards]);

  const uniqueCourses = useMemo(() => {
    const filteredFlashcards = selectedSubject === "all" 
      ? flashcards 
      : flashcards.filter(card => card.subject === selectedSubject);
    const courses = Array.from(new Set(filteredFlashcards.map(card => card.course).filter(Boolean)));
    return courses.sort();
  }, [flashcards, selectedSubject]);

  // Filter flashcards based on selected subject and course
  const filteredFlashcards = useMemo(() => {
    return flashcards.filter(card => {
      const subjectMatch = selectedSubject === "all" || card.subject === selectedSubject;
      const courseMatch = selectedCourse === "all" || card.course === selectedCourse;
      return subjectMatch && courseMatch;
    });
  }, [flashcards, selectedSubject, selectedCourse]);

  // Reset current card index when filters change
  useEffect(() => {
    setCurrentCardIndex(0);
  }, [selectedSubject, selectedCourse]);

  // Reset course filter when subject filter changes
  useEffect(() => {
    if (selectedSubject !== "all") {
      setSelectedCourse("all");
    }
  }, [selectedSubject]);

  useEffect(() => {
    const fetchFlashcards = async () => {
      try {
        const { data, error } = await supabase
          .from('Cards')
          .select(`
            *,
            materials (
              id,
              title
            )
          `)
          .order('created_at', { ascending: false });

        if (error) {
          console.error('Error fetching flashcards:', error);
          toast({
            title: "Error",
            description: "Failed to load flashcards. Please try again.",
            variant: "destructive",
          });
          return;
        }

        // Transform the data to match our interface
        const transformedData = (data || []).map(card => ({
          ...card,
          id: card.id.toString(),
          difficulty: "Medium", // Default since it's not in the database yet
          created_at: card.created_at
        }));

        setFlashcards(transformedData);
      } catch (error) {
        console.error('Error fetching flashcards:', error);
        toast({
          title: "Error",
          description: "Failed to load flashcards. Please try again.",
          variant: "destructive",
        });
      } finally {
        setIsLoading(false);
      }
    };

    fetchFlashcards();
  }, [toast]);

  const clearFilters = () => {
    setSelectedSubject("all");
    setSelectedCourse("all");
  };

  const handleDeleteFlashcard = async (id: string) => {
    try {
      const { error } = await supabase
        .from('Cards')
        .delete()
        .eq('id', parseInt(id));

      if (error) {
        console.error('Error deleting flashcard:', error);
        toast({
          title: "Error",
          description: "Failed to delete flashcard. Please try again.",
          variant: "destructive",
        });
        return;
      }

      const updatedFlashcards = flashcards.filter(card => card.id !== id);
      setFlashcards(updatedFlashcards);
      
      toast({
        title: "Success",
        description: "Flashcard deleted successfully!",
      });

      // Adjust current index if necessary
      if (currentCardIndex >= filteredFlashcards.length - 1) {
        setCurrentCardIndex(Math.max(0, filteredFlashcards.length - 2));
      }
    } catch (error) {
      console.error('Error deleting flashcard:', error);
      toast({
        title: "Error",
        description: "Failed to delete flashcard. Please try again.",
        variant: "destructive",
      });
    }
  };

  const handleEditFlashcard = (id: string) => {
    navigate(`/create-flashcard?edit=${id}`);
  };

  const goToNextCard = () => {
    setCurrentCardIndex((prevIndex) => 
      prevIndex < filteredFlashcards.length - 1 ? prevIndex + 1 : 0
    );
  };

  const goToPreviousCard = () => {
    setCurrentCardIndex((prevIndex) => 
      prevIndex > 0 ? prevIndex - 1 : filteredFlashcards.length - 1
    );
  };

  const handleDifficultyChange = async (id: string, newDifficulty: string) => {
    // For now, just update local state since difficulty isn't in the database yet
    const updatedFlashcards = flashcards.map(card => 
      card.id === id ? { ...card, difficulty: newDifficulty } : card
    );
    setFlashcards(updatedFlashcards);
    
    toast({
      title: "Difficulty Updated",
      description: "Difficulty level has been updated locally.",
    });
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
          <div>
            <h1 className="text-3xl font-bold text-foreground mb-2">Flashcards</h1>
            <p className="text-muted-foreground">Review your flashcards and test your knowledge</p>
          </div>

          {/* Filter Menu */}
          {flashcards.length > 0 && (
            <Card className="p-4 bg-card border-border">
              <div className="flex items-center gap-4 flex-wrap">
                <div className="flex items-center gap-2">
                  <Filter className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm font-medium text-foreground">Filter by:</span>
                </div>
                
                <div className="flex items-center gap-2">
                  <span className="text-sm text-muted-foreground">Subject:</span>
                  <Select value={selectedSubject} onValueChange={setSelectedSubject}>
                    <SelectTrigger className="w-40 bg-input border-border">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Subjects</SelectItem>
                      {uniqueSubjects.map((subject) => (
                        <SelectItem key={subject} value={subject}>
                          {subject.charAt(0).toUpperCase() + subject.slice(1)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-sm text-muted-foreground">Course:</span>
                  <Select 
                    value={selectedCourse} 
                    onValueChange={setSelectedCourse}
                    disabled={selectedSubject === "all"}
                  >
                    <SelectTrigger className="w-40 bg-input border-border">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Courses</SelectItem>
                      {uniqueCourses.map((course) => (
                        <SelectItem key={course} value={course}>
                          {course}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {(selectedSubject !== "all" || selectedCourse !== "all") && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={clearFilters}
                    className="border-border hover:bg-accent"
                  >
                    <X className="h-3 w-3 mr-1" />
                    Clear Filters
                  </Button>
                )}

                <div className="ml-auto text-sm text-muted-foreground">
                  Showing {filteredFlashcards.length} of {flashcards.length} cards
                </div>
              </div>
            </Card>
          )}

          {isLoading ? (
            <Card className="p-8 text-center bg-card border-border">
              <p className="text-muted-foreground">Loading flashcards...</p>
            </Card>
          ) : filteredFlashcards.length === 0 ? (
            <Card className="p-8 text-center bg-card border-border">
              <h2 className="text-xl font-semibold text-foreground mb-2">
                {flashcards.length === 0 ? "No flashcards yet" : "No flashcards match your filters"}
              </h2>
              <p className="text-muted-foreground mb-6">
                {flashcards.length === 0 
                  ? "Create your first flashcard to start studying" 
                  : "Try adjusting your filters or create new flashcards"
                }
              </p>
              <div className="flex justify-center gap-4">
                <Button
                  onClick={() => navigate("/create-flashcard")}
                  className="bg-brand-purple hover:bg-brand-purple/90 text-white"
                >
                  <Plus className="h-4 w-4 mr-2" />
                  Create Flashcard
                </Button>
                {flashcards.length > 0 && (
                  <Button
                    variant="outline"
                    onClick={clearFilters}
                    className="border-border hover:bg-accent"
                  >
                    <X className="h-4 w-4 mr-2" />
                    Clear Filters
                  </Button>
                )}
              </div>
            </Card>
          ) : (
            <div className="space-y-6">
              {/* Card counter and source material */}
              <div className="text-center space-y-2">
                <p className="text-sm text-muted-foreground">
                  Card {currentCardIndex + 1} of {filteredFlashcards.length}
                </p>
                {filteredFlashcards[currentCardIndex].materials && (
                  <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
                    <BookOpen className="h-3 w-3" />
                    <span>Source: {filteredFlashcards[currentCardIndex].materials.title}</span>
                  </div>
                )}
              </div>

              {/* Current flashcard */}
              <div className="max-w-2xl mx-auto">
                <FlipCard
                  key={filteredFlashcards[currentCardIndex].id}
                  question={filteredFlashcards[currentCardIndex].question}
                  answer={filteredFlashcards[currentCardIndex].answer}
                  subject={filteredFlashcards[currentCardIndex].subject}
                  course={filteredFlashcards[currentCardIndex].course}
                  difficulty={filteredFlashcards[currentCardIndex].difficulty}
                  flashcardId={filteredFlashcards[currentCardIndex].id}
                  onSubmitAnswer={(userAnswer) => {
                    console.log("User answered:", userAnswer);
                    // TODO: Implement difficulty tracking logic
                  }}
                  onNextCard={goToNextCard}
                  onEdit={handleEditFlashcard}
                  onDelete={handleDeleteFlashcard}
                  onDifficultyChange={handleDifficultyChange}
                />
              </div>

              {/* Navigation buttons */}
              <div className="flex justify-center gap-4">
                <Button
                  variant="outline"
                  onClick={goToPreviousCard}
                  disabled={filteredFlashcards.length <= 1}
                >
                  Previous
                </Button>
                <Button
                  variant="outline"
                  onClick={goToNextCard}
                  disabled={filteredFlashcards.length <= 1}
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