import { useState, useEffect, useRef } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import { 
  Download, 
  X, 
  FileText, 
  Image, 
  File, 
  ChevronLeft, 
  ChevronRight,
  Play,
  Pause,
  BookOpen,
  Brain,
  Search,
  Volume2,
  Loader2
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import * as pdfjsLib from 'pdfjs-dist';
import * as mammoth from 'mammoth';
import WordDocumentViewer from './WordDocumentViewer';

// Set up PDF.js worker with robust error handling
const setupPdfWorker = async () => {
  const workerUrls = [
    'https://cdn.jsdelivr.net/npm/pdfjs-dist@5.4.54/build/pdf.worker.min.js',
    'https://unpkg.com/pdfjs-dist@5.4.54/build/pdf.worker.min.js',
    'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.8.69/pdf.worker.min.js'
  ];
  
  for (const workerUrl of workerUrls) {
    try {
      pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;
      // Test if the worker loads properly
      await new Promise((resolve, reject) => {
        const testWorker = new Worker(workerUrl);
        testWorker.onmessage = resolve;
        testWorker.onerror = reject;
        testWorker.postMessage({ type: 'test' });
        setTimeout(() => {
          testWorker.terminate();
          resolve(true);
        }, 1000);
      });
      console.log('PDF.js worker loaded successfully:', workerUrl);
      break;
    } catch (error) {
      console.warn('Failed to load PDF.js worker from:', workerUrl, error);
    }
  }
};

setupPdfWorker();

interface Material {
  id: string;
  title: string;
  file_name: string;
  file_path: string;
  file_size: number;
  file_type: string;
  extracted_text?: string;
  ai_summary?: string;
  key_concepts?: string[];
  word_count?: number;
  reading_time_minutes?: number;
  processing_status?: string;
  conversion_status?: string;
  converted_file_path?: string;
}

interface EnhancedFileViewerProps {
  material: Material | null;
  open: boolean;
  onClose: () => void;
}

type ViewMode = 'original' | 'text' | 'summary' | 'study';

const EnhancedFileViewer = ({ material, open, onClose }: EnhancedFileViewerProps) => {
  const { toast } = useToast();
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [pdfDoc, setPdfDoc] = useState<any>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [scale, setScale] = useState(1.2);
  const [viewMode, setViewMode] = useState<ViewMode>('original');
  const [materialData, setMaterialData] = useState<Material | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    if (material && open) {
      setMaterialData(material);
      loadFile();
      checkProcessingStatus();
    } else {
      cleanupResources();
    }
    
    return () => {
      cleanupResources();
    };
  }, [material, open]);

  useEffect(() => {
    if (pdfDoc && viewMode === 'original' && material?.file_type === 'application/pdf') {
      renderPdfPage(currentPage);
    }
  }, [pdfDoc, currentPage, scale, viewMode]);

  const cleanupResources = () => {
    if (fileUrl) {
      URL.revokeObjectURL(fileUrl);
      setFileUrl(null);
    }
    if (audioUrl) {
      URL.revokeObjectURL(audioUrl);
      setAudioUrl(null);
    }
    setPdfDoc(null);
    setCurrentPage(1);
    setTotalPages(0);
    setIsPlaying(false);
  };

  const checkProcessingStatus = async () => {
    if (!material) return;

    try {
      const { data, error } = await supabase
        .from('materials')
        .select('extracted_text, ai_summary, key_concepts, word_count, reading_time_minutes, processing_status')
        .eq('id', material.id)
        .single();

      if (error) throw error;

      if (data) {
        setMaterialData(prev => ({ ...prev!, ...data }));
        
        // If not processed yet and supported file type, trigger processing
        if (data.processing_status === 'pending' && isSupportedForProcessing(material.file_type)) {
          await processMaterial();
        }
      }
    } catch (error) {
      console.error('Error checking processing status:', error);
    }
  };

  const isSupportedForProcessing = (fileType: string) => {
    return fileType === 'application/pdf' || 
           fileType.includes('text/') || 
           fileType.includes('application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  };

  const processMaterial = async () => {
    if (!material) return;

    setProcessing(true);
    let progressToast: any;
    
    try {
      // Show progress toast
      progressToast = toast({
        title: "Processing Material",
        description: "Extracting text and generating AI insights...",
        duration: 0 // Don't auto-dismiss
      });

      let extractedText = '';
      
      // Extract text based on file type with better error handling
      if (material.file_type === 'application/pdf') {
        if (!pdfDoc) {
          // Try to load PDF if not already loaded
          await loadFile();
          if (!pdfDoc) throw new Error('PDF not loaded');
        }
        
        progressToast.update({
          title: "Processing Material",
          description: "Extracting text from PDF..."
        });
        
        extractedText = await extractPdfText();
        console.log('Extracted PDF text length:', extractedText.length);
        
      } else if (material.file_type?.includes('text/') || material.file_type === 'application/rtf') {
        progressToast.update({
          title: "Processing Material",
          description: "Extracting text from file..."
        });
        // For text files, let the server handle extraction
        extractedText = '';
        
      } else if (material.file_type?.includes('application/vnd.openxmlformats-officedocument.wordprocessingml.document')) {
        progressToast.update({
          title: "Processing Material",
          description: "Extracting text from Word document..."
        });
        extractedText = await extractWordText();
        console.log('Extracted Word text length:', extractedText.length);
      }

      progressToast.update({
        title: "Processing Material", 
        description: "Generating AI summary and key concepts..."
      });

      const { data, error } = await supabase.functions.invoke('process-material', {
        body: { 
          materialId: material.id,
          extractedText: extractedText
        }
      });

      if (error) throw error;

      if (data) {
        const finalText = data.extractedText || extractedText;
        setMaterialData(prev => ({
          ...prev!,
          extracted_text: finalText,
          ai_summary: data.aiSummary,
          key_concepts: data.keyConcepts,
          word_count: data.wordCount,
          processing_status: 'completed'
        }));

        // Dismiss progress toast
        if (progressToast?.dismiss) progressToast.dismiss();

        toast({
          title: "Processing Complete",
          description: `Extracted ${data.wordCount || 0} words and generated AI insights.`
        });
      }
    } catch (error) {
      console.error('Error processing material:', error);
      
      // Dismiss progress toast
      if (progressToast?.dismiss) progressToast.dismiss();
      
      // Update status to failed
      setMaterialData(prev => prev ? ({
        ...prev,
        processing_status: 'failed'
      }) : prev);

      toast({
        title: "Processing Failed",
        description: error instanceof Error ? error.message : "Failed to process material. Please try again.",
        variant: "destructive"
      });
    } finally {
      setProcessing(false);
    }
  };

  const extractPdfText = async (): Promise<string> => {
    if (!pdfDoc) {
      console.warn('PDF document not loaded');
      return '';
    }
    
    try {
      let fullText = '';
      const numPages = pdfDoc.numPages;
      console.log(`Extracting text from ${numPages} pages`);
      
      for (let i = 1; i <= numPages; i++) {
        try {
          const page = await pdfDoc.getPage(i);
          const textContent = await page.getTextContent();
          
          if (textContent.items && textContent.items.length > 0) {
            const pageText = textContent.items
              .filter((item: any) => item.str && typeof item.str === 'string')
              .map((item: any) => item.str.trim())
              .filter(str => str.length > 0)
              .join(' ');
            
            if (pageText.length > 0) {
              fullText += pageText + '\n\n';
            }
          }
        } catch (pageError) {
          console.error(`Error extracting text from page ${i}:`, pageError);
          // Continue with other pages
        }
      }
      
      const finalText = fullText.trim();
      console.log('Total extracted text length:', finalText.length);
      
      if (finalText.length === 0) {
        console.warn('No text extracted from PDF - may be image-based or encrypted');
      }
      
      return finalText;
    } catch (error) {
      console.error('Error extracting PDF text:', error);
      return '';
    }
  };

  const extractWordText = async (): Promise<string> => {
    if (!fileUrl) return '';
    
    try {
      const response = await fetch(fileUrl);
      const arrayBuffer = await response.arrayBuffer();
      const result = await mammoth.extractRawText({ arrayBuffer });
      return result.value;
    } catch (error) {
      console.error('Error extracting Word text:', error);
      return '';
    }
  };

  const loadFile = async () => {
    if (!material) return;

    setLoading(true);
    try {
      console.log(`Loading file for material: ${material.id}`);
      
      // Determine which file to load - prioritize converted Word over PDF
      const isConvertedPdf = material.file_type === 'application/pdf' && 
                            material.conversion_status === 'completed' && 
                            material.converted_file_path;
      
      const filePathToUse = isConvertedPdf ? material.converted_file_path : material.file_path;
      const effectiveFileType = isConvertedPdf ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' : material.file_type;
      
      console.log(`Using ${isConvertedPdf ? 'converted Word' : 'original'} file: ${filePathToUse}`);

      const { data, error } = await supabase.storage
        .from('materials')
        .download(filePathToUse);

      if (error) throw error;

      const url = URL.createObjectURL(data);
      setFileUrl(url);

      // Handle different file types based on effective type
      if (effectiveFileType === 'application/pdf') {
        const arrayBuffer = await data.arrayBuffer();
        await loadPdf(arrayBuffer);
      } else if (effectiveFileType?.includes('wordprocessingml') || effectiveFileType?.includes('msword')) {
        // For Word documents (including converted ones), we'll use the WordDocumentViewer
        // The text extraction will be handled by the process-material function
      } else if (effectiveFileType?.startsWith('text/')) {
        const text = await data.text();
        // Store extracted text for display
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

  const loadPdf = async (arrayBuffer: ArrayBuffer) => {
    try {
      console.log('Loading PDF with array buffer size:', arrayBuffer.byteLength);
      
      const loadingTask = pdfjsLib.getDocument({ 
        data: arrayBuffer,
        verbosity: 0 // Reduce PDF.js console output
      });
      
      const pdf = await loadingTask.promise;
      
      console.log('PDF loaded successfully. Pages:', pdf.numPages);
      setPdfDoc(pdf);
      setTotalPages(pdf.numPages);
      setCurrentPage(1);
      
      return pdf;
    } catch (error) {
      console.error('Error loading PDF:', error);
      toast({
        title: "PDF Loading Error",
        description: "Failed to load PDF. The file may be corrupted or password-protected.",
        variant: "destructive"
      });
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
    } catch (error) {
      console.error('Error rendering PDF page:', error);
    }
  };

  const handleTextToSpeech = async (text: string) => {
    if (!text) return;

    try {
      setIsPlaying(true);
      
      const { data, error } = await supabase.functions.invoke('text-to-speech', {
        body: { 
          text: text.substring(0, 4000), // Limit text length for TTS
          voice: 'alloy',
          speed: 1.0
        }
      });

      if (error) throw error;

      // Create audio from base64
      const audioBlob = new Blob(
        [Uint8Array.from(atob(data.audioContent), c => c.charCodeAt(0))],
        { type: 'audio/mpeg' }
      );
      
      const url = URL.createObjectURL(audioBlob);
      setAudioUrl(url);
      
      if (audioRef.current) {
        audioRef.current.src = url;
        audioRef.current.play();
        
        audioRef.current.onended = () => {
          setIsPlaying(false);
        };
      }

    } catch (error) {
      console.error('Error with text-to-speech:', error);
      toast({
        title: "Text-to-Speech Error",
        description: "Failed to generate audio.",
        variant: "destructive"
      });
      setIsPlaying(false);
    }
  };

  const stopTextToSpeech = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setIsPlaying(false);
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

  const renderOriginalView = () => {
    if (!fileUrl || !material) return null;

    if (material.file_type === 'application/pdf') {
      return (
        <div className="w-full h-full flex flex-col">
          <div className="flex-1 overflow-auto flex justify-center items-center p-4">
            <canvas 
              ref={canvasRef}
              className="max-w-full max-h-full border border-border rounded shadow-sm"
            />
          </div>
          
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
              </div>
            </div>
          )}
        </div>
      );
    }

    if (material.file_type.includes('application/vnd.openxmlformats-officedocument.wordprocessingml.document')) {
      return (
        <WordDocumentViewer
          fileUrl={fileUrl}
          fileName={material.file_name}
          onTextToSpeech={handleTextToSpeech}
          onDownload={handleDownload}
          isPlaying={isPlaying}
          onStopSpeech={stopTextToSpeech}
        />
      );
    }

    if (material.file_type.startsWith('image/')) {
      return (
        <div className="flex justify-center items-center h-full p-4">
          <img
            src={fileUrl}
            alt={material.title}
            className="max-w-full max-h-full object-contain rounded"
          />
        </div>
      );
    }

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

  const renderTextView = () => {
    if (!materialData?.extracted_text) {
      return (
        <div className="flex flex-col justify-center items-center h-full p-8 text-center">
          <BookOpen className="w-12 h-12 text-muted-foreground mb-4" />
          <h3 className="text-lg font-medium mb-2">Text Not Available</h3>
          <p className="text-muted-foreground mb-4">
            {processing ? 'Processing document to extract text...' : 'Text extraction is not available for this file type or has not been processed yet.'}
          </p>
            {materialData?.processing_status === 'failed' && (
              <div className="flex flex-col items-center gap-3 mb-4">
                <p className="text-sm text-muted-foreground">Processing failed. Would you like to try again?</p>
                <Button
                  size="sm"
                  onClick={() => processMaterial()}
                  disabled={processing}
                >
                  {processing ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin mr-2" />
                      Retrying...
                    </>
                  ) : (
                    'Retry Processing'
                  )}
                </Button>
              </div>
            )}
        </div>
      );
    }

    return (
      <div className="h-full flex flex-col">
        <div className="flex items-center justify-between p-4 border-b">
          <div className="flex items-center gap-4">
            <h3 className="font-semibold">Text View</h3>
            {materialData.word_count && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <span>{materialData.word_count.toLocaleString()} words</span>
                {materialData.reading_time_minutes && (
                  <span>• {materialData.reading_time_minutes} min read</span>
                )}
              </div>
            )}
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={() => isPlaying ? stopTextToSpeech() : handleTextToSpeech(materialData.extracted_text!)}
            disabled={!materialData.extracted_text}
          >
            {isPlaying ? (
              <>
                <Pause className="w-4 h-4 mr-2" />
                Stop
              </>
            ) : (
              <>
                <Volume2 className="w-4 h-4 mr-2" />
                Listen
              </>
            )}
          </Button>
        </div>
        
        <ScrollArea className="flex-1 p-6">
          <div className="max-w-none prose prose-sm dark:prose-invert">
            {materialData.extracted_text.split('\n\n').map((paragraph, index) => (
              <p key={index} className="mb-4 leading-relaxed">
                {paragraph}
              </p>
            ))}
          </div>
        </ScrollArea>
      </div>
    );
  };

  const renderSummaryView = () => {
    if (!materialData?.ai_summary) {
      return (
        <div className="flex flex-col justify-center items-center h-full p-8 text-center">
          <Brain className="w-12 h-12 text-muted-foreground mb-4" />
          <h3 className="text-lg font-medium mb-2">Summary Not Available</h3>
          <p className="text-muted-foreground mb-4">
            {processing ? 'Generating AI summary...' : 'AI summary is not available for this material yet.'}
          </p>
          {processing && <Loader2 className="w-6 h-6 animate-spin" />}
          {materialData?.processing_status === 'failed' && (
            <div className="flex flex-col items-center gap-3 mt-4">
              <p className="text-sm text-muted-foreground">Processing failed. Would you like to try again?</p>
              <Button
                size="sm"
                onClick={() => processMaterial()}
                disabled={processing}
              >
                {processing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin mr-2" />
                    Retrying...
                  </>
                ) : (
                  'Retry Processing'
                )}
              </Button>
            </div>
          )}
        </div>
      );
    }

    return (
      <div className="h-full flex flex-col p-6">
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-xl font-semibold">AI Summary</h3>
          <Button
            size="sm"
            variant="outline"
            onClick={() => isPlaying ? stopTextToSpeech() : handleTextToSpeech(materialData.ai_summary!)}
          >
            {isPlaying ? (
              <>
                <Pause className="w-4 h-4 mr-2" />
                Stop
              </>
            ) : (
              <>
                <Volume2 className="w-4 h-4 mr-2" />
                Listen
              </>
            )}
          </Button>
        </div>
        
        <Card className="mb-6">
          <CardHeader>
            <CardTitle className="text-lg">Summary</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="leading-relaxed">{materialData.ai_summary}</p>
          </CardContent>
        </Card>

        {materialData.key_concepts && materialData.key_concepts.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Key Concepts</CardTitle>
              <CardDescription>
                Important terms and topics from this material
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap gap-2">
                {materialData.key_concepts.map((concept, index) => (
                  <Badge key={index} variant="secondary">
                    {concept}
                  </Badge>
                ))}
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    );
  };

  const renderStudyView = () => {
    return (
      <div className="h-full p-6">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 h-full">
          <div className="space-y-4">
            <h3 className="text-xl font-semibold">Study Mode</h3>
            
            {materialData?.ai_summary && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Quick Summary</CardTitle>
                </CardHeader>
                <CardContent className="text-sm">
                  <p>{materialData.ai_summary.substring(0, 200)}...</p>
                </CardContent>
              </Card>
            )}

            {materialData?.key_concepts && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Key Concepts</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="flex flex-wrap gap-1">
                    {materialData.key_concepts.slice(0, 10).map((concept, index) => (
                      <Badge key={index} variant="outline" className="text-xs">
                        {concept}
                      </Badge>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Study Stats</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                {materialData?.word_count && (
                  <div className="flex justify-between">
                    <span>Words:</span>
                    <span>{materialData.word_count.toLocaleString()}</span>
                  </div>
                )}
                {materialData?.reading_time_minutes && (
                  <div className="flex justify-between">
                    <span>Reading Time:</span>
                    <span>{materialData.reading_time_minutes} minutes</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>File Size:</span>
                  <span>{(material?.file_size! / 1024 / 1024).toFixed(1)} MB</span>
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="bg-muted/20 rounded-md overflow-hidden">
            {viewMode === 'study' && material?.file_type === 'application/pdf' && (
              <div className="h-full flex flex-col">
                <div className="flex-1 overflow-auto flex justify-center items-center p-2">
                  <canvas 
                    ref={canvasRef}
                    className="max-w-full max-h-full border border-border rounded shadow-sm"
                    style={{ transform: 'scale(0.8)' }}
                  />
                </div>
                
                {totalPages > 0 && (
                  <div className="p-2 border-t bg-muted/20 flex items-center justify-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
                      disabled={currentPage <= 1}
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </Button>
                    
                    <span className="text-xs text-muted-foreground">
                      {currentPage}/{totalPages}
                    </span>
                    
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setCurrentPage(Math.min(totalPages, currentPage + 1))}
                      disabled={currentPage >= totalPages}
                    >
                      <ChevronRight className="w-4 h-4" />
                    </Button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onClose}>
        <DialogContent className="max-w-7xl w-[95vw] h-[90vh] p-0">
          <DialogHeader className="p-6 pb-0">
            <DialogTitle className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                {material && getFileIcon(material.file_type)}
                <span className="truncate">{material?.title}</span>
                {processing && <Loader2 className="w-4 h-4 animate-spin ml-2" />}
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
                <Loader2 className="w-8 h-8 animate-spin mr-2" />
                <p>Loading file...</p>
              </div>
            ) : (
              <Tabs value={viewMode} onValueChange={(value) => setViewMode(value as ViewMode)} className="h-full flex flex-col">
                <TabsList className="grid w-full grid-cols-4 mb-4">
                  <TabsTrigger value="original" className="flex items-center gap-2">
                    <File className="w-4 h-4" />
                    Original
                  </TabsTrigger>
                  <TabsTrigger value="text" className="flex items-center gap-2">
                    <BookOpen className="w-4 h-4" />
                    Text
                  </TabsTrigger>
                  <TabsTrigger value="summary" className="flex items-center gap-2">
                    <Brain className="w-4 h-4" />
                    Summary
                  </TabsTrigger>
                  <TabsTrigger value="study" className="flex items-center gap-2">
                    <Search className="w-4 h-4" />
                    Study Mode
                  </TabsTrigger>
                </TabsList>
                
                <div className="flex-1 bg-muted/10 rounded-md overflow-hidden">
                  <TabsContent value="original" className="h-full m-0">
                    {renderOriginalView()}
                  </TabsContent>
                  
                  <TabsContent value="text" className="h-full m-0">
                    {renderTextView()}
                  </TabsContent>
                  
                  <TabsContent value="summary" className="h-full m-0">
                    {renderSummaryView()}
                  </TabsContent>
                  
                  <TabsContent value="study" className="h-full m-0">
                    {renderStudyView()}
                  </TabsContent>
                </div>
              </Tabs>
            )}
          </div>
        </DialogContent>
      </Dialog>
      
      {/* Hidden audio element for text-to-speech */}
      <audio ref={audioRef} style={{ display: 'none' }} />
    </>
  );
};

export default EnhancedFileViewer;