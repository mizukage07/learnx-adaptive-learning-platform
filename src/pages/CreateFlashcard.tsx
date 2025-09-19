import { useState, useEffect } from "react";
import { useNavigate, Link, NavLink, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Trash2, Save, BookOpen, Upload, Library, Plus, FileText } from "lucide-react";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/components/ui/use-toast";

interface Material {
  id: string;
  title: string;
  subject: string;
  course: string;
}

const CreateFlashcard = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { toast } = useToast();
  const [course, setCourse] = useState("");
  const [customCourse, setCustomCourse] = useState("");
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [subject, setSubject] = useState("");
  const [materialId, setMaterialId] = useState<string>("none");
  const [materials, setMaterials] = useState<Material[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  // Fetch materials when component mounts or subject/course changes
  useEffect(() => {
    fetchMaterials();
  }, [subject, course]);

  const fetchMaterials = async () => {
    try {
      let query = supabase.from('materials').select('id, title, subject, course');
      
      if (subject && subject !== 'other') {
        query = query.eq('subject', subject.charAt(0).toUpperCase() + subject.slice(1));
      }
      
      if (course && course !== 'custom') {
        query = query.eq('course', course);
      }

      const { data, error } = await query.order('title');
      
      if (error) throw error;
      setMaterials(data || []);
    } catch (error) {
      console.error('Error fetching materials:', error);
    }
  };

  // Course options based on subject
  const getCourseOptions = (subject: string) => {
    const courseMap: Record<string, string[]> = {
      mathematics: ["Algebra", "Calculus", "Geometry", "Statistics", "Trigonometry"],
      science: ["Biology", "Chemistry", "Physics", "Earth Science", "Astronomy"],
      history: ["World History", "US History", "Ancient History", "Modern History", "European History"],
      language: ["English", "Spanish", "French", "German", "Mandarin"],
      other: ["General Studies", "Test Prep", "Miscellaneous"]
    };
    return courseMap[subject] || [];
  };

  const sidebarItems = [
    { icon: BookOpen, label: "Flashcards", href: "/flashcards" },
    { icon: Plus, label: "Create Flashcard", href: "/create-flashcard" },
    { icon: Upload, label: "Upload Material", href: "/upload" },
    { icon: Library, label: "Library", href: "/library" },
  ];

  const handleClearAll = () => {
    setSubject("");
    setCourse("");
    setCustomCourse("");
    setQuestion("");
    setAnswer("");
    setMaterialId("none");
  };

  const handleSaveFlashcard = async () => {
    if (!question.trim() || !answer.trim()) return;
    
    setIsLoading(true);
    
    try {
      const finalCourse = course === "custom" ? customCourse : course;
      
      const cardData = { 
        question: question.trim(), 
        answer: answer.trim(), 
        subject: subject.charAt(0).toUpperCase() + subject.slice(1) || "Other", 
        course: finalCourse || "General",
        material_id: materialId === "none" ? null : materialId || null
      };

      // Route API calls to backend server on port 3001
      const backendUrl = window.location.hostname === 'localhost' 
        ? 'http://localhost:3001' 
        : `${window.location.protocol}//${window.location.hostname}:3001`;
        
      const response = await fetch(`${backendUrl}/api/flashcards`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${(await supabase.auth.getSession()).data.session?.access_token || ''}`
        },
        body: JSON.stringify(cardData)
      });

      if (!response.ok) {
        let errorData;
        try {
          errorData = await response.json();
        } catch (e) {
          errorData = { error: `Server error: ${response.status} ${response.statusText}` };
        }
        console.error('Error saving flashcard:', errorData);
        toast({
          title: "Error",
          description: errorData.error || "Failed to save flashcard. Please try again.",
          variant: "destructive",
        });
        return;
      }

      // Get the response data
      const responseData = await response.json();

      toast({
        title: "Success",
        description: "Flashcard saved successfully!",
      });

      // Clear form and navigate to flashcards page
      handleClearAll();
      navigate("/flashcards");
    } catch (error) {
      console.error('Error saving flashcard:', error);
      toast({
        title: "Error",
        description: "Failed to save flashcard. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex">
      {/* Sidebar */}
      <div className="w-64 bg-sidebar border-r border-sidebar-border p-4">
        <Link 
          to="/" 
          className="flex items-center space-x-2 mb-8 hover:opacity-80 transition-opacity duration-200"
        >
          <div className="w-8 h-8 bg-gradient-to-r from-brand-purple to-brand-pink rounded-lg flex items-center justify-center">
            <span className="text-white font-bold text-sm">FL</span>
          </div>
          <span className="text-sidebar-foreground font-semibold text-xl">FlashLearn</span>
        </Link>

        <nav className="space-y-2">
          {sidebarItems.map((item) => (
            <NavLink
              key={item.label}
              to={item.href}
              className={({ isActive }) =>
                cn(
                  "flex items-center space-x-3 px-3 py-2 rounded-lg transition-colors duration-200",
                  isActive
                    ? "bg-brand-purple text-white"
                    : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                )
              }
            >
              <item.icon className="h-5 w-5" />
              <span>{item.label}</span>
            </NavLink>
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
              {/* Subject and Course */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label className="text-sm font-medium text-foreground">Subject</label>
                  <Select value={subject} onValueChange={(value) => {
                    setSubject(value);
                    setCourse(""); // Reset course when subject changes
                    setCustomCourse(""); // Reset custom course too
                  }}>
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
                  <label className="text-sm font-medium text-foreground">Course</label>
                  <Select value={course} onValueChange={setCourse}>
                    <SelectTrigger className="bg-input border-border">
                      <SelectValue placeholder={subject ? "Select a course" : "Select subject first"} />
                    </SelectTrigger>
                    <SelectContent>
                      {getCourseOptions(subject).map((courseOption) => (
                        <SelectItem key={courseOption} value={courseOption}>
                          {courseOption}
                        </SelectItem>
                      ))}
                      <SelectItem value="custom">Other (Type your own)</SelectItem>
                    </SelectContent>
                  </Select>
                  {course === "custom" && (
                    <Input
                      placeholder="Enter custom course name..."
                      value={customCourse}
                      onChange={(e) => setCustomCourse(e.target.value)}
                      className="mt-2 bg-input border-border"
                    />
                  )}
                </div>
              </div>

              {/* Source Material (Optional) */}
              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground flex items-center gap-2">
                  <FileText className="h-4 w-4" />
                  Source Material (Optional)
                </label>
                <Select value={materialId} onValueChange={setMaterialId}>
                  <SelectTrigger className="bg-input border-border">
                    <SelectValue placeholder={materials.length > 0 ? "Select source material" : "No materials available"} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">None</SelectItem>
                    {materials.map((material) => (
                      <SelectItem key={material.id} value={material.id}>
                        {material.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {materials.length === 0 && subject && (
                  <p className="text-xs text-muted-foreground">
                    No materials found for {subject}{course && ` - ${course}`}. 
                    <Button variant="link" className="h-auto p-0 text-xs ml-1" onClick={() => navigate('/upload')}>
                      Upload material
                    </Button>
                  </p>
                )}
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
                  disabled={!question.trim() || !answer.trim() || isLoading}
                  className="bg-brand-purple hover:bg-brand-purple/90 text-white"
                >
                  <Save className="h-4 w-4 mr-2" />
                  {isLoading ? "Saving..." : "Save Flashcard"}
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