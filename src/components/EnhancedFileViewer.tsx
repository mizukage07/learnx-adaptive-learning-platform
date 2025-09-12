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
  Play,
  Pause,
  BookOpen,
  Brain,
  Search,
  Volume2,
  Loader2,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import * as pdfjsLib from 'pdfjs-dist';
import * as mammoth from 'mammoth';
import WordDocumentViewer from './WordDocumentViewer';
import ContinuousPdfViewer, { ContinuousPdfViewerRef } from './ContinuousPdfViewer';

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
}

interface EnhancedFileViewerProps {
  material: Material | null;
  open: boolean;
  onClose: () => void;
  targetPage?: number;
  targetChapter?: string;
  targetSection?: string;
  answerText?: string;
}

type ViewMode = 'original' | 'text' | 'summary' | 'study';

const EnhancedFileViewer = ({ material, open, onClose, targetPage, targetChapter, targetSection, answerText }: EnhancedFileViewerProps) => {
  const { toast } = useToast();
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>('original');
  const [materialData, setMaterialData] = useState<Material | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [useNativePdfViewer, setUseNativePdfViewer] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [foundPage, setFoundPage] = useState<number | null>(null);
  const [pageInput, setPageInput] = useState('');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [extHighlights, setExtHighlights] = useState<any[]>([]);
  const audioRef = useRef<HTMLAudioElement>(null);
  const pdfViewerRef = useRef<ContinuousPdfViewerRef>(null);
  const fsRef = useRef<HTMLDivElement>(null);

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

  // keep UI in sync with browser fullscreen changes
  useEffect(() => {
    const onChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onChange);
    // Safari prefix (harmless elsewhere)
    // @ts-ignore
    document.addEventListener('webkitfullscreenchange', onChange);
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      // @ts-ignore
      document.removeEventListener('webkitfullscreenchange', onChange);
    };
  }, []);

  const trySearch = async (term: string) => {
    const v = pdfViewerRef.current;
    if (!v || !term) return false;
    for (let i = 0; i < 3; i++) {
      const result = await v.findNext(term);
      if (result) return true;
      await new Promise((r) => setTimeout(r, 300 * (i + 1)));
    }
    return false;
  };

  const STICKY_HEADER_OFFSET = 72; // Adjust to your app's header height

  const jump = async () => {
    const v = pdfViewerRef.current;
    if (!v) return;

    // 1) wait until the viewer reports ready
    await v.whenReady();

    // 2) page has priority; try a few nearby indices in case of off-by-one
    if (Number.isFinite(targetPage)) {
      for (let i = 0; i < 5; i++) {
        const ok = await v.ensurePageRendered(targetPage!, 1500);
        if (ok) {
          v.scrollToPage(targetPage!);
          toast({ title: "Review focus", description: `Jumped to page ${targetPage}.` });
          setViewMode('original');
          return;
        }
        await new Promise(r => setTimeout(r, 200));
      }
    }

    // 3) Prefer answer text (most precise), then section, then chapter
    const terms = [
      (answerText ?? "").trim(),
      targetSection ? `Section ${targetSection}` : "",
      targetChapter ? `Chapter ${targetChapter}` : "",
      targetSection ?? "",
      targetChapter ?? "",
    ].filter(Boolean);

    for (const term of terms) {
      for (let i = 0; i < 4; i++) {
        const found = await v.findNext(term);
        if (found) {
          // Add offset for sticky header
          window.scrollBy({ top: -STICKY_HEADER_OFFSET, behavior: "smooth" });
          toast({ title: "Review focus", description: `Found "${term}".` });
          setViewMode('original');
          return;
        }
        await new Promise(r => setTimeout(r, 250 * (i + 1)));
      }
    }

    toast({
      variant: "destructive",
      title: "Couldn't jump to that spot",
      description: "Try clicking 'Jump to focus' again after the PDF finishes rendering.",
    });
  };

  // "Highlight Answer" functionality
  const highlightAnswer = async () => {
    const v = pdfViewerRef.current;
    if (!v || !answerText) return;
    await v.whenReady();
    v.clearHighlights("search");
    const ok = await v.findNext(answerText);
    if (!ok) {
      toast({ variant: "destructive", title: "Not found in PDF", description: "Try a shorter phrase." });
    } else {
      // Add offset for sticky header
      window.scrollBy({ top: -STICKY_HEADER_OFFSET, behavior: "smooth" });
      toast({ title: "Answer highlighted", description: "Scroll jumped to the first match." });
    }
  };

  // Handle user-created highlights
  const onCreateHighlight = async (h: any) => {
    setExtHighlights((cur) => [...cur, h]);
    try {
      const { data: user } = await supabase.auth.getUser();
      if (!user.user?.id) return;
      
      const { error } = await supabase.from("material_highlights").insert({
        user_id: user.user.id,
        material_id: material!.id,
        page: h.page,
        kind: h.kind,
        color: h.color,
        rects: h.rects,
        text: h.text ?? null,
      } as any);
      if (error) throw error;
      toast({ title: "Saved highlight" });
    } catch (e: any) {
      toast({ variant: "destructive", title: "Save failed", description: e?.message || String(e) });
    }
  };

  // Load saved highlights for this material
  useEffect(() => {
    const loadHighlights = async () => {
      if (!material?.id) return;
      const { data } = await supabase
        .from("material_highlights")
        .select("page, kind, color, rects, text")
        .eq("material_id", material.id)
        .order("created_at", { ascending: true });
      const parsed = (data || []) as any[];
      setExtHighlights(
        parsed.map((r) => ({
          page: r.page,
          kind: r.kind,
          color: r.color || undefined,
          rects: r.rects,
          text: r.text || undefined,
        })),
      );
    };
    loadHighlights();
  }, [material?.id]);

  // Auto-navigate to target section/page when viewer opens
  useEffect(() => {
    if (!open || !material) return;
    if (!targetPage && !targetChapter && !targetSection) return;
    
    // Only attempt navigation for PDF files
    if (material.file_type === 'application/pdf') {
      // Small initial delay gives the viewer time to mount before whenReady()
      const t = setTimeout(() => { void jump(); }, 350);
      return () => clearTimeout(t);
    }
  }, [open, material, targetPage, targetChapter, targetSection]);

  const enterFullscreen = async () => {
    const el = fsRef.current;
    if (!el) return;
    try {
      if (el.requestFullscreen) await el.requestFullscreen();
      // @ts-ignore - Safari
      else if (el.webkitRequestFullscreen) await el.webkitRequestFullscreen();
    } catch (e) {
      console.error('Failed to enter fullscreen:', e);
    }
  };

  const exitFullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      // @ts-ignore - Safari
      else if (document.webkitFullscreenElement) await document.webkitExitFullscreen();
    } catch (e) {
      console.error('Failed to exit fullscreen:', e);
    }
  };

  // PDF rendering is now handled by ContinuousPdfViewer

  const cleanupResources = () => {
    if (fileUrl) {
      URL.revokeObjectURL(fileUrl);
      setFileUrl(null);
    }
    if (audioUrl) {
      URL.revokeObjectURL(audioUrl);
      setAudioUrl(null);
    }
    setIsPlaying(false);
    setSearchQuery('');
    setFoundPage(null);
    setPageInput('');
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
        progressToast.update({
          title: "Processing Material",
          description: "Extracting text from PDF..."
        });
        
        // Text extraction will be handled by the server-side function
        extractedText = '';
        console.log('PDF text extraction delegated to server');
        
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

  // PDF text extraction is now handled by server-side processing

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
      
      const { data, error } = await supabase.storage
        .from('materials')
        .download(material.file_path);

      if (error) throw error;

      const url = URL.createObjectURL(data);
      setFileUrl(url);

      // File URL is now ready for all file types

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

  // PDF loading and rendering is now handled by ContinuousPdfViewer

  const handleFindNext = async () => {
    if (!searchQuery.trim()) return;
    const result = await pdfViewerRef.current?.findNext(searchQuery.trim());
    setFoundPage(result ? 1 : null); // Simplified - just indicate if found
  };

  const handleGoToPage = () => {
    const pageNumber = Number(pageInput);
    if (!pageNumber || pageNumber < 1) return;
    const maxPages = pdfViewerRef.current?.getNumPages?.() ?? 0;
    if (pageNumber > maxPages) return;
    pdfViewerRef.current?.scrollToPage(pageNumber);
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
        <div className="space-y-4">
          {/* Review Focus Banner */}
          {(targetPage || targetChapter || targetSection) && (
            <div className="mb-2 flex items-center justify-between rounded-lg border p-2 text-sm bg-accent/10 border-accent/20">
              <div>
                <strong>Review Focus:</strong>{" "}
                {targetPage ? `Page ${targetPage}` : null}
                {targetChapter ? ` | Chapter ${targetChapter}` : null}
                {targetSection ? ` | Section ${targetSection}` : null}
              </div>
              <Button size="sm" variant="secondary" onClick={() => void jump()}>
                Jump to focus
              </Button>
            </div>
          )}

          {/* PDF Toolbar */}
          <div className="flex flex-wrap items-center gap-3 p-3 border border-border rounded-lg bg-muted/30">
            <div className="flex items-center gap-2 mr-auto">
              <span className="text-sm font-medium truncate max-w-[300px]" title={material?.file_name}>
                {material?.file_name || 'Document'}
              </span>
              {foundPage && (
                <Badge variant="secondary" className="text-xs">
                  Found on page {foundPage}
                </Badge>
              )}
            </div>
            
            <div className="flex items-center gap-2">
              {/* Search */}
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Find text..."
                className="h-9 w-40 rounded-md border border-input bg-background px-3 text-sm outline-none placeholder:text-muted-foreground focus:border-ring"
              />
              <Button variant="outline" size="sm" onClick={handleFindNext}>
                Find
              </Button>
              
              {/* Go to page */}
              <input
                value={pageInput}
                onChange={(e) => setPageInput(e.target.value)}
                placeholder="Page #"
                type="number"
                className="h-9 w-20 rounded-md border border-input bg-background px-3 text-sm outline-none placeholder:text-muted-foreground focus:border-ring"
              />
              <Button variant="outline" size="sm" onClick={handleGoToPage}>
                Go
              </Button>
              
              {/* Native viewer toggle */}
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={useNativePdfViewer}
                  onChange={(e) => setUseNativePdfViewer(e.target.checked)}
                  className="rounded"
                />
                Native
              </label>
            </div>
          </div>

          {/* PDF Content */}
          {useNativePdfViewer ? (
            <div className="overflow-hidden rounded-lg border border-border">
              <iframe 
                src={fileUrl} 
                className="w-full h-[70vh] bg-background" 
                title="PDF (native viewer)" 
              />
            </div>
          ) : (
            <ContinuousPdfViewer ref={pdfViewerRef} fileUrl={fileUrl} />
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
        <div className="flex justify-center items-start h-full p-4">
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

          <div className="bg-muted/20 rounded-md overflow-hidden h-96">
            {viewMode === 'study' && material?.file_type === 'application/pdf' && fileUrl && (
              <div className="h-full">
                <ContinuousPdfViewer ref={pdfViewerRef} fileUrl={fileUrl} />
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
        <DialogContent
          className="max-w-7xl w-[95vw] h-[90vh] p-0 flex flex-col overflow-hidden"
          aria-describedby="file-viewer-content"
        >
          {/* Wrap header + body so this exact area goes fullscreen */}
          <div ref={fsRef} className="h-full flex flex-col">
            <DialogHeader className="p-6 pb-0">
              <DialogTitle className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  {material && getFileIcon(material.file_type)}
                  <span className="truncate">{material?.title}</span>
                  {processing && <Loader2 className="w-4 h-4 animate-spin ml-2" />}
                </div>

                <div className="flex items-center gap-2">
                  {/* NEW: Fullscreen toggle */}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={isFullscreen ? exitFullscreen : enterFullscreen}
                    title={isFullscreen ? 'Exit full screen' : 'Full screen'}
                  >
                    {isFullscreen ? (
                      <>
                        <Minimize2 className="w-4 h-4 mr-2" />
                        Exit Full Screen
                      </>
                    ) : (
                      <>
                        <Maximize2 className="w-4 h-4 mr-2" />
                        Full Screen
                      </>
                    )}
                  </Button>

                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleDownload}
                    disabled={!fileUrl}
                  >
                    <Download className="w-4 h-4 mr-2" />
                    Download
                  </Button>

                  <Button variant="outline" size="sm" onClick={onClose}>
                    <X className="w-4 h-4" />
                  </Button>
                </div>
              </DialogTitle>
            </DialogHeader>
            
            {/* BODY */}
            <div className="flex-1 min-h-0 p-6 pt-0 flex flex-col">
              {loading ? (
                <div className="flex justify-center items-center h-full">
                  <Loader2 className="w-8 h-8 animate-spin mr-2" />
                  <p>Loading file...</p>
                </div>
              ) : (
                <Tabs value={viewMode} onValueChange={(value) => setViewMode(value as ViewMode)} className="flex-1 min-h-0 flex flex-col">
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

                  {/* Scrollable area for tab content */}
                  <div className="flex-1 min-h-0 rounded-md bg-muted/10">
                    <div className="h-full overflow-auto rounded-md overscroll-contain">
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
                  </div>
                </Tabs>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>
      
      {/* Hidden audio element for text-to-speech */}
      <audio ref={audioRef} style={{ display: 'none' }} />
    </>
  );
};

export default EnhancedFileViewer;