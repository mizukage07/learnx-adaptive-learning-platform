import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  useCallback,
} from "react";
import * as pdfjsLib from "pdfjs-dist";
import { Button } from "@/components/ui/button";
import { Search, ZoomIn, ZoomOut, Maximize, Minimize } from "lucide-react";
import "../pdfjs-setup";
import type { PageHighlight, NormalizedRect } from "@/types/highlights";
import { Minus, Plus, ZoomIn as ZoomInIcon, Square } from 'lucide-react';

interface ContinuousPdfViewerProps {
  fileUrl: string;
  highlights?: PageHighlight[];
  onCreateHighlight?: (h: PageHighlight) => void;
  enableSelectionHighlight?: boolean;
}

interface ContinuousPdfViewerRef {
  scrollToPage: (pageNumber: number) => void;
  setZoom: (zoom: number) => void;
  getNumPages: () => number;
  findNext: (query: string) => Promise<boolean>;
  isReady: () => boolean;
  whenReady: () => Promise<void>;
  ensurePageRendered: (pageNumber: number, timeoutMs?: number) => Promise<boolean>;
  setSearchHighlights: (hs: PageHighlight[]) => void;
  clearHighlights: (kind?: "search" | "answer" | "user") => void;
  scrollToRect: (pageNumber: number, rect: NormalizedRect, headerOffset?: number) => void;
}

interface PageState {
  canvas?: HTMLCanvasElement | null;
  textLayer?: HTMLDivElement | null;
  highlightLayer?: HTMLDivElement | null;
  rendered: boolean;
}

type FitMode = 'fit-width' | 'fit-page' | 'manual';

const ZoomControls: React.FC<{ 
  zoom: number; 
  setZoom: (zoom: number) => void;
  fitMode: FitMode;
  setFitMode: (mode: FitMode) => void;
}> = ({ zoom, setZoom, fitMode, setFitMode }) => {
  const handleZoomOut = () => {
    setFitMode('manual');
    setZoom(Math.max(0.5, zoom - 0.25));
  };
  
  const handleZoomIn = () => {
    setFitMode('manual');
    setZoom(Math.min(3, zoom + 0.25));
  };

  return (
    <div className="flex items-center gap-2 rounded-md border border-border bg-muted/40 p-1">
      <button
        onClick={handleZoomOut}
        className="p-1 hover:bg-accent rounded"
        disabled={zoom <= 0.5}
      >
        <Minus className="h-4 w-4" />
      </button>
      <span className="text-xs px-2 min-w-[60px] text-center">
        {Math.round(zoom * 100)}%
      </span>
      <button
        onClick={handleZoomIn}
        className="p-1 hover:bg-accent rounded"
        disabled={zoom >= 3}
      >
        <Plus className="h-4 w-4" />
      </button>
      <div className="w-px h-4 bg-border mx-1" />
      <button
        onClick={() => setFitMode('fit-width')}
        className={`p-1 hover:bg-accent rounded text-xs px-2 ${fitMode === 'fit-width' ? 'bg-accent' : ''}`}
        title="Fit to width"
      >
        Fit Width
      </button>
      <button
        onClick={() => setFitMode('fit-page')}
        className={`p-1 hover:bg-accent rounded ${fitMode === 'fit-page' ? 'bg-accent' : ''}`}
        title="Fit page"
      >
        <Square className="h-4 w-4" />
      </button>
    </div>
  );
};

const ContinuousPdfViewer = forwardRef<ContinuousPdfViewerRef, ContinuousPdfViewerProps>(
  ({ fileUrl, highlights = [], onCreateHighlight, enableSelectionHighlight }, ref) => {
    const [pdfDocument, setPdfDocument] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
    const [numPages, setNumPages] = useState(0);
    const [zoom, setZoom] = useState(1.3);
    const [fitMode, setFitMode] = useState<FitMode>('fit-width');
    const [containerWidth, setContainerWidth] = useState(800);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const containerRef = useRef<HTMLDivElement>(null);
    const readyRef = useRef(false);
    const readyWaiters = useRef<Array<() => void>>([]);
    const pagesRef = useRef<Map<number, PageState>>(new Map());
    const searchHighlightsRef = useRef<PageHighlight[]>([]);

    const markReady = useCallback(() => {
      if (!readyRef.current) {
        readyRef.current = true;
        readyWaiters.current.forEach((w) => w());
        readyWaiters.current = [];
      }
    }, []);

    const whenReady = useCallback(() =>
      readyRef.current ? Promise.resolve() : new Promise<void>((r) => readyWaiters.current.push(r))
    , []);

    const pageClientSize = useCallback((pageNumber: number) => {
      const host = pagesRef.current.get(pageNumber) as any;
      if (!host?.root) return { w: 1, h: 1 };
      return { w: host.root.clientWidth, h: host.root.clientHeight };
    }, []);

    const refreshPageHighlights = useCallback((pageNumber: number) => {
      const host = pagesRef.current.get(pageNumber) as any;
      if (!host?.highlightLayer) return;
      const layer = host.highlightLayer as HTMLDivElement;
      layer.innerHTML = "";

      const all = [...(highlights || []), ...searchHighlightsRef.current].filter(
        (h) => h.page === pageNumber,
      );
      if (!all.length) return;

      const { w, h } = pageClientSize(pageNumber);

      for (const hlt of all) {
        for (const r of hlt.rects) {
          const box = document.createElement("div");
          box.style.position = "absolute";
          box.style.left = `${r.x * w}px`;
          box.style.top = `${r.y * h}px`;
          box.style.width = `${r.w * w}px`;
          box.style.height = `${r.h * h}px`;
          box.style.background = (hlt.color || "rgba(180, 131, 255, 0.35)");
          box.style.borderRadius = "4px";
          layer.appendChild(box);
        }
      }
    }, [highlights, pageClientSize]);

    const redrawAllHighlights = useCallback(() => {
      for (let p = 1; p <= numPages; p++) refreshPageHighlights(p);
    }, [numPages, refreshPageHighlights]);

    const attachSelectionHandler = useCallback((pageNumber: number) => {
      if (!enableSelectionHighlight || !onCreateHighlight) return;
      const host = pagesRef.current.get(pageNumber) as any;
      if (!host?.root) return;

      if (host._selectionAttached) return;
      host._selectionAttached = true;

      host.root.addEventListener("mouseup", () => {
        const sel = window.getSelection();
        if (!sel || sel.isCollapsed) return;
        const rectList = sel.getRangeAt(0).getClientRects();
        if (!rectList.length) return;

        const { left: cL, top: cT, width: cW, height: cH } =
          host.root.getBoundingClientRect();
        const rects: NormalizedRect[] = [];
        for (const r of Array.from(rectList)) {
          rects.push({
            x: Math.max(0, (r.left - cL) / cW),
            y: Math.max(0, (r.top - cT) / cH),
            w: Math.min(1, r.width / cW),
            h: Math.min(1, r.height / cH),
          });
        }
        sel.removeAllRanges();
        onCreateHighlight?.({
          page: pageNumber,
          kind: "user",
          rects,
          color: "rgba(255, 226, 143, 0.45)",
        });
      });
    }, [enableSelectionHighlight, onCreateHighlight]);

    // Enhanced PDF loading with text layers
    useEffect(() => {
      let cancelled = false;

      const loadPdf = async () => {
        if (!fileUrl) {
          setError("No file URL provided");
          setLoading(false);
          return;
        }

        try {
          setLoading(true);
          setError(null);
          readyRef.current = false;
          pagesRef.current.clear();

          const pdf = await pdfjsLib.getDocument(fileUrl).promise;
          if (cancelled) return;

          setPdfDocument(pdf);
          setNumPages(pdf.numPages);

          // Render pages with text layers
          for (let p = 1; p <= pdf.numPages; p++) {
            if (cancelled) break;
            await renderPageWithTextLayer(pdf, p);
            if (p === 1) markReady(); // Mark ready after first page
          }

          markReady(); // Also mark ready when all pages are done
        } catch (err) {
          if (!cancelled) {
            setError(`Failed to load PDF: ${err instanceof Error ? err.message : String(err)}`);
          }
        } finally {
          if (!cancelled) {
            setLoading(false);
          }
        }
      };

      loadPdf();

      return () => {
        cancelled = true;
      };
    }, [fileUrl, zoom, fitMode, containerWidth, markReady, refreshPageHighlights, attachSelectionHandler]);

    const renderPageWithTextLayer = async (pdf: pdfjsLib.PDFDocumentProxy, pageNumber: number) => {
      const page = await pdf.getPage(pageNumber);
      
      // Calculate scale based on fit mode
      const viewport = page.getViewport({ scale: 1 });
      let scale: number;
      
      if (fitMode === 'fit-width') {
        scale = (containerWidth / viewport.width) * zoom;
      } else if (fitMode === 'fit-page') {
        const containerHeight = window.innerHeight * 0.8;
        const widthScale = containerWidth / viewport.width;
        const heightScale = containerHeight / viewport.height;
        scale = Math.min(widthScale, heightScale) * zoom;
      } else {
        scale = zoom;
      }
      
      const scaledViewport = page.getViewport({ scale });

      const host = ensurePageHost(pageNumber, scaledViewport.width, scaledViewport.height);

      // Canvas render
      let canvas = host.canvas!;
      if (!canvas) {
        canvas = document.createElement("canvas");
        host.canvas = canvas;
        canvas.className = "block shadow-lg border border-white/10 bg-white";
        host.root!.appendChild(canvas);
      }
      
      const dpr = window.devicePixelRatio || 1;
      const ctx = canvas.getContext("2d")!;
      canvas.width = Math.ceil(scaledViewport.width * dpr);
      canvas.height = Math.ceil(scaledViewport.height * dpr);
      canvas.style.width = `${scaledViewport.width}px`;
      canvas.style.height = `${scaledViewport.height}px`;
      
      ctx.scale(dpr, dpr);

      await page.render({ 
        canvasContext: ctx, 
        viewport: scaledViewport,
        canvas: canvas 
      }).promise;

      // Text layer
      let textLayer = host.textLayer!;
      if (!textLayer) {
        textLayer = document.createElement("div");
        host.textLayer = textLayer;
        textLayer.className = "pdf-textLayer absolute inset-0 pointer-events-auto";
        host.root!.appendChild(textLayer);
      }
      
      textLayer.innerHTML = "";
      const textContent = await page.getTextContent();
      const textItems = textContent.items as any[];
      textItems.forEach((item) => {
        const tx = pdfjsLib.Util.transform(scaledViewport.transform, item.transform);
        const x = tx[4], y = tx[5];
        const fontHeight = Math.hypot(tx[2], tx[3]);
        const span = document.createElement("span");
        span.textContent = item.str;
        span.style.position = "absolute";
        span.style.left = `${x}px`;
        span.style.top = `${scaledViewport.height - y - fontHeight}px`;
        span.style.height = `${fontHeight}px`;
        const width = item.width * scale;
        span.style.width = `${width}px`;
        span.style.whiteSpace = "pre";
        span.style.transformOrigin = "left top";
        textLayer.appendChild(span);
      });

      // Highlight layer
      let hLayer = host.highlightLayer!;
      if (!hLayer) {
        hLayer = document.createElement("div");
        host.highlightLayer = hLayer;
        hLayer.className = "absolute inset-0 pointer-events-none";
        host.root!.appendChild(hLayer);
      }
      
      host.rendered = true;
      refreshPageHighlights(pageNumber);
      attachSelectionHandler(pageNumber);
    };

    const ensurePageHost = (pageNumber: number, width: number, height: number) => {
      let host = pagesRef.current.get(pageNumber);
      if (!host) {
        const root = document.createElement("div");
        root.id = `pdf-page-${pageNumber}`;
        root.className = "relative mb-4 w-full flex justify-center";
        root.style.width = `${width}px`;
        root.style.height = `${height}px`;
        containerRef.current?.appendChild(root);
        host = { canvas: null, textLayer: null, highlightLayer: null, rendered: false };
        (host as any).root = root;
        pagesRef.current.set(pageNumber, host);
      } else {
        const root = (host as any).root as HTMLDivElement;
        root.style.width = `${width}px`;
        root.style.height = `${height}px`;
      }
      return host as PageState & { root: HTMLDivElement };
    };

    // Measure container width
    useEffect(() => {
      const container = containerRef.current;
      if (!container) return;

      const updateWidth = () => {
        setContainerWidth(container.clientWidth - 32);
      };

      const resizeObserver = new ResizeObserver(updateWidth);
      resizeObserver.observe(container);
      updateWidth();

      return () => resizeObserver.disconnect();
    }, []);

    const findNext = async (query: string): Promise<boolean> => {
      if (!pdfDocument || !query?.trim()) return false;
      const lc = query.toLowerCase();

      for (let p = 1; p <= pdfDocument.numPages; p++) {
        const ok = await ensurePageRendered(p, 5000);
        if (!ok) continue;

        const page = await pdfDocument.getPage(p);
        const textContent = await page.getTextContent();
        const items = textContent.items as any[];

        const matches: NormalizedRect[] = [];
        
        // Calculate scale like in renderPageWithTextLayer
        const viewport = page.getViewport({ scale: 1 });
        let scale: number;
        
        if (fitMode === 'fit-width') {
          scale = (containerWidth / viewport.width) * zoom;
        } else if (fitMode === 'fit-page') {
          const containerHeight = window.innerHeight * 0.8;
          const widthScale = containerWidth / viewport.width;
          const heightScale = containerHeight / viewport.height;
          scale = Math.min(widthScale, heightScale) * zoom;
        } else {
          scale = zoom;
        }
        
        const scaledViewport = page.getViewport({ scale });

        items.forEach((it) => {
          const s = (it.str || "").toString();
          if (!s || !s.toLowerCase().includes(lc)) return;

          const tx = pdfjsLib.Util.transform(scaledViewport.transform, it.transform);
          const x = tx[4], y = tx[5];
          const fontH = Math.hypot(tx[2], tx[3]);
          const width = it.width * scale;
          
          matches.push({
            x: x / scaledViewport.width,
            y: (scaledViewport.height - y - fontH) / scaledViewport.height,
            w: width / scaledViewport.width,
            h: fontH / scaledViewport.height,
          });
        });

        if (matches.length) {
          searchHighlightsRef.current = [
            { page: p, kind: "search", rects: matches, color: "rgba(80,180,255,0.35)", text: query },
          ];
          refreshPageHighlights(p);
          scrollToRect(p, matches[0], 0);
          return true;
        }
      }
      return false;
    };

    const scrollToPage = (pageNumber: number) => {
      const el = document.getElementById(`pdf-page-${pageNumber}`);
      el?.scrollIntoView({ behavior: "smooth", block: "start" });
    };

    const scrollToRect = (pageNumber: number, rect: NormalizedRect, headerOffset = 0) => {
      const host = pagesRef.current.get(pageNumber) as any;
      const root = host?.root as HTMLDivElement | undefined;
      if (!root) return;
      const { top: rootTop } = root.getBoundingClientRect();
      const pageTop = window.scrollY + rootTop;
      const y = pageTop + rect.y * root.clientHeight - headerOffset;
      window.scrollTo({ top: y, behavior: "smooth" });
    };

    const ensurePageRendered = async (pageNumber: number, timeoutMs = 5000): Promise<boolean> => {
      const start = Date.now();
      while (Date.now() - start < timeoutMs) {
        const host = pagesRef.current.get(pageNumber);
        if (host?.rendered) return true;
        await new Promise((r) => setTimeout(r, 120));
      }
      return false;
    };

    // External highlights change
    useEffect(() => {
      if (numPages) redrawAllHighlights();
    }, [highlights, numPages, redrawAllHighlights]);

    // Re-render when zoom or fit mode changes
    useEffect(() => {
      pagesRef.current.forEach((host) => {
        host.rendered = false;
      });
    }, [zoom, fitMode]);

    useImperativeHandle(ref, () => ({
      scrollToPage,
      setZoom: (newZoom: number) => {
        setFitMode('manual');
        setZoom(Math.min(3, Math.max(0.5, newZoom)));
      },
      getNumPages: () => numPages,
      findNext,
      isReady: () => readyRef.current,
      whenReady,
      ensurePageRendered,
      setSearchHighlights: (hs) => {
        searchHighlightsRef.current = hs;
        redrawAllHighlights();
      },
      clearHighlights: (kind) => {
        if (!kind || kind === "search") searchHighlightsRef.current = [];
        redrawAllHighlights();
      },
      scrollToRect,
    }));

    return (
      <div className="relative min-h-[60vh] bg-background text-foreground">
        <div ref={containerRef} className="mx-auto w-full px-4 py-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-semibold">Document Viewer</h2>
            <ZoomControls zoom={zoom} setZoom={setZoom} fitMode={fitMode} setFitMode={setFitMode} />
          </div>

          {error && (
            <div className="mb-4 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
              {error}
            </div>
          )}

          {loading && !error && (
            <div className="mx-auto flex items-center justify-center rounded-lg border border-border bg-muted/40 p-10 text-muted-foreground h-[60vh]">
              Loading PDF...
            </div>
          )}

          {pdfDocument && !loading && (
            <div className="mx-auto w-full max-w-none">
              {/* PDF pages will be dynamically added here */}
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