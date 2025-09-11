import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FileText, Download, Trash2, BookOpen, Eye, Brain } from 'lucide-react';
import { MaterialProcessor } from '@/components/MaterialProcessor';
import { useSignedUrl } from '@/hooks/useSignedUrl';
import { useAuth } from '@/auth/AuthProvider';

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

interface MaterialCardProps {
  material: Material;
  onView: (material: Material) => void;
  onDownload: (material: Material) => void;
  onDelete: (material: Material) => void;
  onStartAdaptiveStudy: (material: Material) => void;
  onProcessComplete: () => void;
  // Enhanced props for the new functionality
  fileUrl?: string;
  userId?: string;
  processed?: boolean;
  chunkCount?: number;
  onGenerateQuestions?: () => void;
  loadingGeneration?: boolean;
}

export function MaterialCard({ 
  material, 
  onView, 
  onDownload, 
  onDelete, 
  onStartAdaptiveStudy,
  onProcessComplete,
  fileUrl: providedFileUrl,
  userId,
  processed = false,
  chunkCount = 0,
  onGenerateQuestions,
  loadingGeneration = false
}: MaterialCardProps) {
  const { user } = useAuth();
  const fallbackFileUrl = useSignedUrl("materials", material.file_path);
  const fileUrl = providedFileUrl ?? fallbackFileUrl;

  return (
    <Card className="hover:shadow-md transition-shadow">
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
          <div className="text-xs text-muted-foreground">
            AI chunks: {chunkCount}
          </div>
        </div>
        <div className="flex flex-col gap-2">
          {!processed ? (
            <MaterialProcessor 
              materialId={material.id}
              fileUrl={fileUrl}
              userId={userId ?? user?.id}
              onComplete={() => {
                console.log('MaterialProcessor completed for:', material.id);
                onProcessComplete();
              }}
            />
          ) : (
            <div className="flex items-center justify-between">
              <div className="text-xs text-green-600 bg-green-50 px-2 py-1 rounded">
                ✅ Material processed ({chunkCount} chunks)
              </div>
              {onGenerateQuestions && (
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={loadingGeneration}
                  onClick={onGenerateQuestions}
                >
                  {loadingGeneration ? "Generating…" : "Generate Questions"}
                </Button>
              )}
            </div>
          )}
          <Button
            size="sm"
            onClick={() => onStartAdaptiveStudy(material)}
            className="flex-1"
            disabled={!processed}
          >
            <Brain className="w-3 h-3 mr-1" />
            {!processed ? "Process First" : "AI Study Session"}
          </Button>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => onView(material)}
              className="flex-1"
            >
              <Eye className="w-3 h-3 mr-1" />
              View
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => onDownload(material)}
            >
              <Download className="w-3 h-3" />
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => onDelete(material)}
              className="text-destructive hover:text-destructive"
            >
              <Trash2 className="w-3 h-3" />
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}