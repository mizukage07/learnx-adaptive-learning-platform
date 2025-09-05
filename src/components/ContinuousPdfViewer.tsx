import React, { useEffect, useRef, useState, forwardRef, useImperativeHandle } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import { Minus, Plus, ZoomIn } from 'lucide-react';

interface ContinuousPdfViewerProps {
  fileUrl: string;
}

interface ContinuousPdfViewerRef {
  scrollToPage: (pageNumber: number) => void;
  setZoom: (zoom: number) => void;
  getNumPages: () => number;
  findNext: (query: string) => Promise<{ page: number } | null>;
}

interface PageCanvasProps {
  pdf: pdfjsLib.PDFDocumentProxy;
  pageNumber: number;
  zoom: number;
  cacheText: (pageNumber: number, text: string) => void;
}

const PageCanvas: React.FC<PageCanvasProps> = ({ pdf, pageNumber, zoom, cacheText }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isVisible, setIsVisible] = useState(false);
  const [isRendered, setIsRendered] = useState(false);
  const observerRef = useRef<IntersectionObserver>();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    observerRef.current = new IntersectionObserver(
      ([entry]) => setIsVisible(entry.isIntersecting),
      { threshold: 0.1 }
    );

    observerRef.current.observe(canvas);

    return () => {
      observerRef.current?.disconnect();
    };
  }, []);

  useEffect(() => {
    if (!isVisible || !pdf || isRendered) return;

    const renderPage = async () => {
      try {
        const page = await pdf.getPage(pageNumber);
        const canvas = canvasRef.current;
        if (!canvas) return;

        const context = canvas.getContext('2d');
        if (!context) return;

        // Calculate scale for fit-to-width with zoom
        const containerWidth = canvas.parentElement?.clientWidth || 800;
        const viewport = page.getViewport({ scale: 1 });
        const scale = (containerWidth * 0.9 * zoom) / viewport.width;
        const scaledViewport = page.getViewport({ scale });

        // Set canvas size with device pixel ratio for crisp rendering
        const dpr = window.devicePixelRatio || 1;
        canvas.width = scaledViewport.width * dpr;
        canvas.height = scaledViewport.height * dpr;
        canvas.style.width = `${scaledViewport.width}px`;
        canvas.style.height = `${scaledViewport.height}px`;

        context.scale(dpr, dpr);

        // Render the page
        const renderContext = {
          canvasContext: context,
          viewport: scaledViewport,
          canvas: canvas,
        };

        await page.render(renderContext).promise;
        setIsRendered(true);

        // Extract and cache text for search
        try {
          const textContent = await page.getTextContent();
          const text = textContent.items.map((item: any) => item.str).join(' ');
          cacheText(pageNumber, text);
        } catch (error) {
          console.warn(`Failed to extract text from page ${pageNumber}:`, error);
        }
      } catch (error) {
        console.error(`Error rendering page ${pageNumber}:`, error);
      }
    };

    renderPage();
  }, [isVisible, pdf, pageNumber, zoom, isRendered, cacheText]);

  // Re-render when zoom changes
  useEffect(() => {
    if (isRendered) {
      setIsRendered(false);
    }
  }, [zoom]);

  return (
    <div 
      id={`pdf-page-${pageNumber}`}
      className="mb-4 flex justify-center"
    >
      <div className="relative">
        <canvas
          ref={canvasRef}
          className="shadow-lg border border-white/10 bg-white"
          style={{ maxWidth: '100%', height: 'auto' }}
        />
        {!isRendered && isVisible && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/40 text-white/60">
            Loading page {pageNumber}...
          </div>
        )}
        <div className="absolute top-2 right-2 bg-black/60 text-white text-xs px-2 py-1 rounded">
          Page {pageNumber}
        </div>
      </div>
    </div>
  );
};

const ZoomControls: React.FC<{ zoom: number; setZoom: (zoom: number) => void }> = ({ zoom, setZoom }) => {
  const handleZoomOut = () => setZoom(Math.max(0.5, zoom - 0.25));
  const handleZoomIn = () => setZoom(Math.min(3, zoom + 0.25));
  const handleFitToWidth = () => setZoom(1);

  return (
    <div className="flex items-center gap-2 rounded-md border border-white/10 bg-black/40 p-1">
      <button
        onClick={handleZoomOut}
        className="p-1 hover:bg-white/10 rounded"
        disabled={zoom <= 0.5}
      >
        <Minus className="h-4 w-4" />
      </button>
      <span className="text-xs px-2 min-w-[60px] text-center">
        {Math.round(zoom * 100)}%
      </span>
      <button
        onClick={handleZoomIn}
        className="p-1 hover:bg-white/10 rounded"
        disabled={zoom >= 3}
      >
        <Plus className="h-4 w-4" />
      </button>
      <button
        onClick={handleFitToWidth}
        className="p-1 hover:bg-white/10 rounded"
        title="Fit to width"
      >
        <ZoomIn className="h-4 w-4" />
      </button>
    </div>
  );
};

const ContinuousPdfViewer = forwardRef<ContinuousPdfViewerRef, ContinuousPdfViewerProps>(
  ({ fileUrl }, ref) => {
    const [pdf, setPdf] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
    const [zoom, setZoom] = useState(1);
    const [error, setError] = useState<string | null>(null);
    const textCacheRef = useRef<Map<number, string>>(new Map());

    const pages = pdf ? Array.from({ length: pdf.numPages }, (_, i) => i + 1) : [];

    useEffect(() => {
      if (!fileUrl) return;

      const loadPdf = async () => {
        try {
          setError(null);
          const loadingTask = pdfjsLib.getDocument(fileUrl);
          const pdfDocument = await loadingTask.promise;
          setPdf(pdfDocument);
        } catch (err) {
          console.error('Error loading PDF:', err);
          setError('Failed to load PDF document');
        }
      };

      loadPdf();

      return () => {
        if (pdf) {
          pdf.destroy();
        }
      };
    }, [fileUrl]);

    // Imperative API
    useImperativeHandle(ref, () => ({
      scrollToPage: (pageNumber: number) => {
        const element = document.getElementById(`pdf-page-${pageNumber}`);
        if (element) {
          element.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      },
      setZoom: (newZoom: number) => {
        setZoom(Math.min(3, Math.max(0.5, newZoom)));
      },
      getNumPages: () => pdf?.numPages ?? 0,
      findNext: async (query: string) => {
        if (!pdf || !query?.trim()) return null;
        
        const searchQuery = query.toLowerCase();
        
        // Search through cached text
        for (let i = 1; i <= pdf.numPages; i++) {
          let text = textCacheRef.current.get(i);
          
          if (!text) {
            try {
              const page = await pdf.getPage(i);
              const textContent = await page.getTextContent();
              text = textContent.items.map((item: any) => item.str).join(' ');
              textCacheRef.current.set(i, text);
            } catch (error) {
              console.warn(`Failed to extract text from page ${i}:`, error);
              continue;
            }
          }
          
          if (text && text.toLowerCase().includes(searchQuery)) {
            const element = document.getElementById(`pdf-page-${i}`);
            if (element) {
              element.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
            return { page: i };
          }
        }
        
        return null;
      },
    }), [pdf]);

    return (
      <div className="relative min-h-[60vh] bg-background text-foreground">
        <div className="mx-auto max-w-5xl px-4 py-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-semibold">Document Viewer</h2>
            <ZoomControls zoom={zoom} setZoom={setZoom} />
          </div>

          {error && (
            <div className="mb-4 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
              {error}
            </div>
          )}

          {!pdf && !error && (
            <div className="mx-auto flex max-w-4xl items-center justify-center rounded-lg border border-border bg-muted/40 p-10 text-muted-foreground">
              Loading PDF...
            </div>
          )}

          {pdf && (
            <div className="mx-auto max-w-5xl">
              {pages.map((pageNumber) => (
                <PageCanvas
                  key={pageNumber}
                  pdf={pdf}
                  pageNumber={pageNumber}
                  zoom={zoom}
                  cacheText={(pageNum, text) => textCacheRef.current.set(pageNum, text)}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }
);

ContinuousPdfViewer.displayName = 'ContinuousPdfViewer';

export default ContinuousPdfViewer;
export type { ContinuousPdfViewerRef };