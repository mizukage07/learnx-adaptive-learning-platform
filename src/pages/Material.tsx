import { useState, useEffect } from "react";
import { useParams, useSearchParams, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import EnhancedFileViewer from "@/components/EnhancedFileViewer";

type Material = {
  id: string;
  title: string;
  description: string | null;
  file_name: string;
  file_path: string;
  file_size: number;
  file_type: string;
  created_at: string;
  processing_status: string;
  extracted_text: string | null;
  ai_summary: string | null;
  key_concepts?: string[];
  word_count?: number;
  reading_time_minutes?: number;
};

export default function Material() {
  const { materialId } = useParams<{ materialId: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  
  const [material, setMaterial] = useState<Material | null>(null);
  const [loading, setLoading] = useState(true);

  const chapter = searchParams.get('chapter');
  const section = searchParams.get('section');
  const page = searchParams.get('page');

  useEffect(() => {
    if (materialId) {
      loadMaterial();
    }
  }, [materialId]);

  const loadMaterial = async () => {
    try {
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
    } catch (error) {
      console.error('Failed to load material:', error);
      toast({
        title: "Error",
        description: "Failed to load material",
        variant: "destructive",
      });
      navigate("/library");
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="container mx-auto p-6">
        <div className="flex items-center justify-center min-h-[400px]">
          <div className="text-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-4"></div>
            <p className="text-muted-foreground">Loading material...</p>
          </div>
        </div>
      </div>
    );
  }

  if (!material) {
    return (
      <div className="container mx-auto p-6">
        <Button onClick={() => navigate("/library")} variant="ghost" className="mb-6">
          <ArrowLeft className="h-4 w-4 mr-2" />
          Back to Library
        </Button>
        <div className="text-center">
          <p>Material not found.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto p-6">
      <Button onClick={() => navigate("/library")} variant="ghost" className="mb-6">
        <ArrowLeft className="h-4 w-4 mr-2" />
        Back to Library
      </Button>
      
      <div className="mb-6">
        <h1 className="text-2xl font-bold mb-2">{material.title}</h1>
        {material.description && (
          <p className="text-muted-foreground mb-4">{material.description}</p>
        )}
        
        {(chapter || section || page) && (
          <div className="bg-muted p-4 rounded-lg mb-4">
            <h2 className="font-semibold mb-2">Review Focus:</h2>
            <div className="text-sm">
              {chapter && <span>Chapter: {chapter}</span>}
              {section && <span className="ml-4">Section: {section}</span>}
              {page && <span className="ml-4">Page: {page}</span>}
            </div>
          </div>
        )}
      </div>

      <EnhancedFileViewer 
        material={material}
        open={true}
        onClose={() => navigate("/library")}
        targetPage={page ? parseInt(page, 10) : undefined}
        targetChapter={chapter || undefined}
        targetSection={section || undefined}
      />
    </div>
  );
}