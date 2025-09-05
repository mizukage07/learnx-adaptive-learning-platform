import { useState, useEffect, useRef } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Download, X, FileText, Image, File, ChevronLeft, ChevronRight } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import * as pdfjsLib from 'pdfjs-dist';

// Set up PDF.js worker - try CDN fallback if local fails
console.log('Setting PDF.js worker source...');
const workerUrl = `${window.location.origin}/pdf.worker.min.js`;
console.log('Worker URL:', workerUrl);
pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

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
  const [pdfDoc, setPdfDoc] = useState<any>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [scale, setScale] = useState(1.2);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (material && open) {
      loadFile();
    } else {
      cleanupUrl();
      setPdfDoc(null);
      setCurrentPage(1);
      setTotalPages(0);
    }
    
    return () => {
      cleanupUrl();
      setPdfDoc(null);
    };
  }, [material, open]);

  useEffect(() => {
    if (pdfDoc && material?.file_type === 'application/pdf') {
      renderPdfPage(currentPage);
    }
  }, [pdfDoc, currentPage, scale]);

  const loadPdf = async (arrayBuffer: ArrayBuffer) => {
    try {
      const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
      setPdfDoc(pdf);
      setTotalPages(pdf.numPages);
      setCurrentPage(1);
      console.log('PDF loaded with', pdf.numPages, 'pages');
    } catch (error) {
      console.error('Error loading PDF with PDF.js:', error);
      throw error;
    }
  };

  const renderPdfPage = async (pageNum: number) => {
    if (!pdfDoc || !canvasRef.current) return;

    try {
      const page = await pdfDoc.getPage(pageNum);
      const viewport = page.getViewport({ scale });
      
      const canvas = canvasRef.current;
      const context = canvas.getContext('2d');
      canvas.height = viewport.height;
      canvas.width = viewport.width;

      const renderContext = {
        canvasContext: context,
        viewport: viewport
      };

      await page.render(renderContext).promise;
      console.log('PDF page', pageNum, 'rendered successfully');
    } catch (error) {
      console.error('Error rendering PDF page:', error);
    }
  };

  const cleanupUrl = () => {
    if (fileUrl) {
      URL.revokeObjectURL(fileUrl);
      setFileUrl(null);
    }
  };

  const loadFile = async () => {
    if (!material) return;

    console.log('Loading file:', material.title, material.file_path, material.file_type);
    setLoading(true);
    try {
      const { data, error } = await supabase.storage
        .from('materials')
        .download(material.file_path);

      if (error) {
        console.error('Supabase storage error:', error);
        throw error;
      }

      console.log('File downloaded successfully, size:', data.size, 'type:', data.type);
      const url = URL.createObjectURL(data);
      console.log('Created blob URL:', url);
      setFileUrl(url);

      // For PDFs, also load with PDF.js
      if (material.file_type === 'application/pdf') {
        const arrayBuffer = await data.arrayBuffer();
        await loadPdf(arrayBuffer);
      }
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
    console.log('Rendering content for:', material?.file_type, 'URL exists:', !!fileUrl);
    
    if (!fileUrl || !material) {
      console.log('No fileUrl or material available');
      return null;
    }

    if (material.file_type === 'application/pdf') {
      console.log('Rendering PDF with PDF.js, pages:', totalPages);
      return (
        <div className="w-full h-full flex flex-col">
          <div className="flex-1 overflow-auto flex justify-center items-center p-4">
            <canvas 
              ref={canvasRef}
              className="max-w-full max-h-full border border-border rounded shadow-sm"
            />
          </div>
          
          {/* PDF Controls */}
          {totalPages > 0 && (
            <div className="p-4 border-t bg-muted/20 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
                  disabled={currentPage <= 1}
                >
                  <ChevronLeft className="w-4 h-4" />
                  Previous
                </Button>
                
                <span className="text-sm text-muted-foreground">
                  Page {currentPage} of {totalPages}
                </span>
                
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setCurrentPage(Math.min(totalPages, currentPage + 1))}
                  disabled={currentPage >= totalPages}
                >
                  Next
                  <ChevronRight className="w-4 h-4" />
                </Button>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setScale(Math.max(0.5, scale - 0.2))}
                >
                  Zoom Out
                </Button>
                <span className="text-sm text-muted-foreground">
                  {Math.round(scale * 100)}%
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setScale(Math.min(3, scale + 0.2))}
                >
                  Zoom In
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleDownload}
                >
                  <Download className="w-4 h-4 mr-2" />
                  Download
                </Button>
              </div>
            </div>
          )}
        </div>
      );
    }

    if (material.file_type.startsWith('image/')) {
      console.log('Rendering image with URL:', fileUrl);
      return (
        <div className="flex justify-center items-center h-full p-4">
          <img
            src={fileUrl}
            alt={material.title}
            className="max-w-full max-h-full object-contain"
            onLoad={() => console.log('Image loaded')}
            onError={(e) => console.error('Image error:', e)}
          />
        </div>
      );
    }

    // For other file types, show a preview message
    console.log('Showing download option for file type:', material.file_type);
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
          <DialogDescription>
            File viewer for {material?.file_name} ({material?.file_type})
          </DialogDescription>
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