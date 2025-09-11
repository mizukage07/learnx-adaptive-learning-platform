import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Navigation } from "@/components/ui/navigation";
import { FileText, Download, Trash2, BookOpen, Search, Filter, Eye, Brain } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import EnhancedFileViewer from "@/components/EnhancedFileViewer";
import { MaterialProcessor } from "@/components/MaterialProcessor";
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
  const [processingMaterials, setProcessingMaterials] = useState<Set<string>>(new Set());
  const [signedUrls, setSignedUrls] = useState<Record<string, string>>({});

  const navigateToUpload = () => {
    navigate('/upload');
  };

  useEffect(() => {
    fetchMaterials();
  }, []);

  useEffect(() => {
    filterMaterials();
  }, [materials, searchTerm, selectedSubject, selectedCourse]);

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
    // Check if material has been processed (has extracted text or chunks)
    if (!material.extracted_text && material.word_count === 0) {
      toast({
        title: "Material not processed",
        description: "Please process this material first before starting an AI study session.",
        variant: "destructive"
      });
      return;
    }
    navigate(`/study/${material.id}`);
  };

  const getSignedUrl = async (material: Material) => {
    if (!user) {
      console.log('No authenticated user for signed URL');
      return null;
    }
    
    try {
      console.log('Getting signed URL for:', material.file_path);
      const { data, error } = await supabase.storage
        .from('materials')
        .createSignedUrl(material.file_path, 60 * 60); // 1 hour expiry
      
      if (error) {
        console.error('Signed URL error:', error);
        throw error;
      }
      
      console.log('Generated signed URL successfully');
      return data.signedUrl;
    } catch (error) {
      console.error('Error getting signed URL:', error);
      return null;
    }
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
            {filteredMaterials.map((material) => (
              <Card key={material.id} className="hover:shadow-md transition-shadow">
                <CardHeader>
                  <CardTitle className="flex items-start justify-between">
                    <span className="line-clamp-2">{material.title}</span>
                    <FileText className="h-5 w-5 text-primary flex-shrink-0 ml-2" />
                  </CardTitle>
                  <CardDescription className="line-clamp-2">
                    {material.description || "No description provided"}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2 text-sm text-muted-foreground mb-4">
                    {material.subject && (
                      <div>Subject: {material.subject}</div>
                    )}
                    {material.course && (
                      <div>Course: {material.course}</div>
                    )}
                    <div>Size: {(material.file_size / 1024 / 1024).toFixed(2)} MB</div>
                    <div>Uploaded: {new Date(material.upload_date).toLocaleDateString()}</div>
                    <div className="flex items-center gap-1">
                      <BookOpen className="h-3 w-3" />
                      {material.flashcard_count || 0} flashcard(s)
                    </div>
                  </div>
                  <div className="flex flex-col gap-2">
                    {(!material.extracted_text && material.word_count === 0) ? (
                      <MaterialProcessor 
                        materialId={material.id}
                        fileUrl={signedUrls[material.id]}
                        userId={user?.id}
                        onComplete={() => {
                          console.log('MaterialProcessor completed for:', material.id);
                          fetchMaterials();
                          setProcessingMaterials(prev => {
                            const newSet = new Set(prev);
                            newSet.delete(material.id);
                            return newSet;
                          });
                        }}
                      />
                    ) : (
                      <div className="text-xs text-green-600 bg-green-50 px-2 py-1 rounded">
                        ✅ Material processed ({material.word_count} words)
                      </div>
                    )}
                    <Button
                      size="sm"
                      onClick={() => handleStartAdaptiveStudy(material)}
                      className="flex-1"
                      disabled={!material.extracted_text && material.word_count === 0}
                    >
                      <Brain className="w-3 h-3 mr-1" />
                      {(!material.extracted_text && material.word_count === 0) ? 
                        "Process First" : "AI Study Session"
                      }
                    </Button>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleView(material)}
                        className="flex-1"
                      >
                        <Eye className="w-3 h-3 mr-1" />
                        View
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleDownload(material)}
                      >
                        <Download className="w-3 h-3" />
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleDelete(material)}
                        className="text-destructive hover:text-destructive"
                      >
                        <Trash2 className="w-3 h-3" />
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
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