import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Download, X, FileText, Image, File } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";

interface Material {
  id: string;
  title: string;
  file_name: string;
  file_path: string;
  file_size: number;
  file_type: string;
}

interface FileViewerProps {
  material: Material | null;
  open: boolean;
  onClose: () => void;
}

const FileViewer = ({ material, open, onClose }: FileViewerProps) => {
  const { toast } = useToast();
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (material && open) {
      loadFile();
    } else {
      cleanupUrl();
    }
    
    return () => cleanupUrl();
  }, [material, open]);

  const cleanupUrl = () => {
    if (fileUrl) {
      URL.revokeObjectURL(fileUrl);
      setFileUrl(null);
    }
  };

  const loadFile = async () => {
    if (!material) return;

    setLoading(true);
    try {
      const { data, error } = await supabase.storage
        .from('materials')
        .download(material.file_path);

      if (error) throw error;

      const url = URL.createObjectURL(data);
      setFileUrl(url);
    } catch (error) {
      console.error('Error loading file:', error);
      toast({
        title: "Failed to load file",
        description: "Please try again.",
        variant: "destructive"
      });
      onClose();
    } finally {
      setLoading(false);
    }
  };

  const handleDownload = async () => {
    if (!material || !fileUrl) return;

    const a = document.createElement('a');
    a.href = fileUrl;
    a.download = material.file_name;
    a.click();
  };

  const getFileIcon = (fileType: string) => {
    if (fileType.includes('pdf')) return <FileText className="w-4 h-4" />;
    if (fileType.includes('image')) return <Image className="w-4 h-4" />;
    return <File className="w-4 h-4" />;
  };

  const renderFileContent = () => {
    if (!fileUrl || !material) return null;

    if (material.file_type === 'application/pdf') {
      return (
        <iframe
          src={fileUrl}
          className="w-full h-full border-0"
          title={material.title}
        />
      );
    }

    if (material.file_type.startsWith('image/')) {
      return (
        <div className="flex justify-center items-center h-full p-4">
          <img
            src={fileUrl}
            alt={material.title}
            className="max-w-full max-h-full object-contain"
          />
        </div>
      );
    }

    // For other file types, show a preview message
    return (
      <div className="flex flex-col justify-center items-center h-full p-8 text-center">
        {getFileIcon(material.file_type)}
        <h3 className="text-lg font-medium mt-4 mb-2">{material.title}</h3>
        <p className="text-muted-foreground mb-4">
          This file type cannot be previewed in the browser.
        </p>
        <Button onClick={handleDownload}>
          <Download className="w-4 h-4 mr-2" />
          Download to View
        </Button>
      </div>
    );
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-6xl w-[95vw] h-[90vh] p-0">
        <DialogHeader className="p-6 pb-0">
          <DialogTitle className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              {material && getFileIcon(material.file_type)}
              <span className="truncate">{material?.title}</span>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={handleDownload}
                disabled={!fileUrl}
              >
                <Download className="w-4 h-4 mr-2" />
                Download
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={onClose}
              >
                <X className="w-4 h-4" />
              </Button>
            </div>
          </DialogTitle>
        </DialogHeader>
        
        <div className="flex-1 p-6 pt-0">
          {loading ? (
            <div className="flex justify-center items-center h-full">
              <p>Loading file...</p>
            </div>
          ) : (
            <div className="w-full h-full bg-muted/10 rounded-md overflow-hidden">
              {renderFileContent()}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default FileViewer;