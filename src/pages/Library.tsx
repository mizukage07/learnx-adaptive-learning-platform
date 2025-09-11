import { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Navigation } from "@/components/ui/navigation";
import { FileText, Search, Filter } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import EnhancedFileViewer from "@/components/EnhancedFileViewer";
import { MaterialCard } from "@/components/MaterialCard";
import { useAuth } from "@/auth/AuthProvider";

interface Material {
  id: string;
  title: string;
  description: string;
  subject: string;
  course: string;
  file_name: string;
  file_path: string;
  file_size: number;
  file_type: string;
  upload_date: string;
  flashcard_count?: number;
  extracted_text?: string;
  ai_summary?: string;
  key_concepts?: string[];
  word_count?: number;
  reading_time_minutes?: number;
  processing_status?: string;
}

const Library = () => {
  const { toast } = useToast();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [materials, setMaterials] = useState<Material[]>([]);
  const [filteredMaterials, setFilteredMaterials] = useState<Material[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedSubject, setSelectedSubject] = useState("all");
  const [selectedCourse, setSelectedCourse] = useState("all");
  const [viewingMaterial, setViewingMaterial] = useState<Material | null>(null);
  const [signedUrls, setSignedUrls] = useState<Record<string, string>>({});
  const [chunkCounts, setChunkCounts] = useState<Record<string, number>>({});
  const [loadingGen, setLoadingGen] = useState<string | null>(null);

  const navigateToUpload = () => {
    navigate('/upload');
  };

  // Generate questions helper function
  const generateQuestions = async (materialId: string, limit = 6) => {
    setLoadingGen(materialId);
    try {
      const { data, error } = await supabase.functions.invoke("generate-flashcards", {
        body: { materialId, limit },
      });
      if (error || !data?.ok) {
        throw new Error(data?.reason || data?.error || error?.message || "Failed to generate");
      }
      toast({
        title: "Questions ready",
        description: `${data.questions?.length ?? limit} generated.`,
      });
      navigate(`/study/${materialId}`);
    } catch (e: any) {
      toast({
        title: "Generate failed",
        description: e?.message || String(e),
        variant: "destructive",
      });
    } finally {
      setLoadingGen(null);
    }
  };

  useEffect(() => {
    fetchMaterials();
  }, []);

  useEffect(() => {
    filterMaterials();
  }, [materials, searchTerm, selectedSubject, selectedCourse]);

  // Create signed URLs for each material file
  useEffect(() => {
    (async () => {
      if (!materials.length) return;
      const entries: [string, string][] = [];
      for (const material of materials) {
        if (!material.file_path) continue;
        
        const { data, error } = await supabase.storage
          .from('materials')
          .createSignedUrl(material.file_path, 60 * 10); // 10 min
        if (!error && data?.signedUrl) {
          entries.push([material.id, data.signedUrl]);
        }
      }
      setSignedUrls(Object.fromEntries(entries));
    })();
  }, [materials]);

  // Count chunks per material for current user
  useEffect(() => {
    (async () => {
      if (!materials.length || !user?.id) return;
      const pairs = await Promise.all(
        materials.map(async (material) => {
          const { count, error } = await supabase
            .from("material_chunks")
            .select("id", { head: true, count: "exact" })
            .eq("material_id", material.id)
            .eq("user_id", user.id);
          if (error) console.warn("chunk count error", material.id, error.message);
          return [material.id, count ?? 0] as const;
        })
      );
      setChunkCounts(Object.fromEntries(pairs));
    })();
  }, [materials, user?.id]);

  const fetchMaterials = async () => {
    try {
      // Fetch materials with flashcard counts
      const { data: materialsData, error } = await supabase
        .from('materials')
        .select(`
          *,
          Cards!Cards_material_id_fkey(count)
        `)
        .order('upload_date', { ascending: false });

      if (error) throw error;

      // Transform data to include flashcard counts
      const materialsWithCounts = materialsData?.map(material => ({
        ...material,
        flashcard_count: material.Cards?.length || 0
      })) || [];

      setMaterials(materialsWithCounts);
    } catch (error) {
      console.error('Error fetching materials:', error);
      toast({
        title: "Error loading materials",
        description: "Please try again.",
        variant: "destructive"
      });
    } finally {
      setLoading(false);
    }
  };

  const filterMaterials = () => {
    let filtered = materials;

    if (searchTerm) {
      filtered = filtered.filter(material =>
        material.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
        material.description?.toLowerCase().includes(searchTerm.toLowerCase())
      );
    }

    if (selectedSubject && selectedSubject !== "all") {
      filtered = filtered.filter(material => material.subject === selectedSubject);
    }

    if (selectedCourse && selectedCourse !== "all") {
      filtered = filtered.filter(material => material.course === selectedCourse);
    }

    setFilteredMaterials(filtered);
  };

  const handleDownload = async (material: Material) => {
    try {
      const { data, error } = await supabase.storage
        .from('materials')
        .download(material.file_path);

      if (error) throw error;

      const url = URL.createObjectURL(data);
      const a = document.createElement('a');
      a.href = url;
      a.download = material.file_name;
      a.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Error downloading file:', error);
      toast({
        title: "Download failed",
        description: "Please try again.",
        variant: "destructive"
      });
    }
  };

  const handleView = (material: Material) => {
    setViewingMaterial(material);
  };

  const handleStartAdaptiveStudy = (material: Material) => {
    const processed = (chunkCounts[material.id] ?? 0) > 0;
    if (!processed) {
      toast({
        title: "Process first",
        description: "Process the PDF to enable AI study.",
        variant: "destructive"
      });
      return;
    }
    navigate(`/study/${material.id}`);
  };

  const handleDelete = async (material: Material) => {
    if (!confirm(`Are you sure you want to delete "${material.title}"?`)) return;

    try {
      // Delete from storage
      const { error: storageError } = await supabase.storage
        .from('materials')
        .remove([material.file_path]);

      if (storageError) throw storageError;

      // Delete from database
      const { error: dbError } = await supabase
        .from('materials')
        .delete()
        .eq('id', material.id);

      if (dbError) throw dbError;

      toast({
        title: "Material deleted",
        description: `"${material.title}" has been removed.`
      });

      fetchMaterials();
    } catch (error) {
      console.error('Error deleting material:', error);
      toast({
        title: "Delete failed",
        description: "Please try again.",
        variant: "destructive"
      });
    }
  };

  const getUniqueSubjects = () => {
    return [...new Set(materials.map(m => m.subject).filter(Boolean))];
  };

  const getUniqueCourses = () => {
    const filteredBySubject = selectedSubject && selectedSubject !== "all"
      ? materials.filter(m => m.subject === selectedSubject)
      : materials;
    return [...new Set(filteredBySubject.map(m => m.course).filter(Boolean))];
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background">
        <Navigation />
        <main className="container mx-auto px-4 py-8">
          <div className="flex justify-center items-center min-h-[400px]">
            <p>Loading materials...</p>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Navigation />
      <main className="container mx-auto px-4 py-8">
        <div className="mb-8">
          <div className="flex justify-between items-center mb-6">
            <div>
              <h1 className="text-3xl font-bold">Material Library</h1>
              <p className="text-muted-foreground">Manage your study materials</p>
            </div>
            <Button onClick={navigateToUpload}>
              Upload Material
            </Button>
          </div>

          {/* Filters */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
            <div className="relative">
              <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search materials..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-9"
              />
            </div>
            <Select value={selectedSubject} onValueChange={setSelectedSubject}>
              <SelectTrigger>
                <SelectValue placeholder="All subjects" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All subjects</SelectItem>
                {getUniqueSubjects().map(subject => (
                  <SelectItem key={subject} value={subject}>
                    {subject}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={selectedCourse} onValueChange={setSelectedCourse}>
              <SelectTrigger>
                <SelectValue placeholder="All courses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All courses</SelectItem>
                {getUniqueCourses().map(course => (
                  <SelectItem key={course} value={course}>
                    {course}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button 
              variant="outline" 
              onClick={() => {
                setSearchTerm("");
                setSelectedSubject("all");
                setSelectedCourse("all");
              }}
            >
              <Filter className="w-4 h-4 mr-2" />
              Clear Filters
            </Button>
          </div>
        </div>

        {/* Materials Grid */}
        {filteredMaterials.length === 0 ? (
          <div className="text-center py-12">
            <FileText className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
            <h3 className="text-lg font-medium mb-2">No materials found</h3>
            <p className="text-muted-foreground mb-4">
              {materials.length === 0 
                ? "Upload your first study material to get started"
                : "Try adjusting your search or filters"
              }
            </p>
            {materials.length === 0 && (
              <Button onClick={navigateToUpload}>
                Upload Material
              </Button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredMaterials.map((material) => {
              const processed = (chunkCounts[material.id] ?? 0) > 0;
              const fileUrl = signedUrls[material.id];
              const userId = user?.id;

              return (
                <MaterialCard
                  key={material.id}
                  material={material}
                  onView={handleView}
                  onDownload={handleDownload}
                  onDelete={handleDelete}
                  onStartAdaptiveStudy={handleStartAdaptiveStudy}
                  onProcessComplete={async () => {
                    // Update chunk counts first
                    if (userId && material.id) {
                      const { count } = await supabase
                        .from("material_chunks")
                        .select("id", { head: true, count: "exact" })
                        .eq("material_id", material.id)
                        .eq("user_id", userId);
                      setChunkCounts(prev => ({ ...prev, [material.id]: count ?? 0 }));
                    }
                    
                    // Auto-generate questions and navigate to study
                    toast({
                      title: "Material processed",
                      description: "Generating questions…",
                    });
                    await generateQuestions(material.id, 6);
                  }}
                  // Pass enhanced props for the new functionality
                  fileUrl={fileUrl}
                  userId={userId}
                  processed={processed}
                  chunkCount={chunkCounts[material.id] ?? 0}
                  onGenerateQuestions={() => generateQuestions(material.id, 6)}
                  loadingGeneration={loadingGen === material.id}
                />
              );
            })}
          </div>
        )}
      </main>
      
      <EnhancedFileViewer
        material={viewingMaterial}
        open={!!viewingMaterial}
        onClose={() => setViewingMaterial(null)}
      />
    </div>
  );
};

export default Library;