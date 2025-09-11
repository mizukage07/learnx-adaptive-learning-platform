import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { useToast } from '@/hooks/use-toast';
import { supabase } from "@/integrations/supabase/client";
import { pdfjsLib } from "@/pdf/worker";

interface MaterialProcessorProps {
  materialId: string;
  /** Provide these to enable REAL processing; if omitted, we simulate */
  fileUrl?: string;   // signed URL to the uploaded PDF
  userId?: string;    // current auth user's id (auth.uid())
  onComplete?: () => void;
}

function chunkText(text: string, max = 1500, overlap = 150): string[] {
  const cleaned = (text ?? "").toString();
  if (!cleaned.length) return [];

  const safeMax = Math.max(1, Math.floor(max));
  let safeOverlap = Math.max(0, Math.floor(overlap));
  if (safeOverlap >= safeMax) {
    // Ensure progress moves forward to avoid infinite loop on short texts
    safeOverlap = Math.floor(safeMax / 3);
  }
  const step = Math.max(1, safeMax - safeOverlap);

  const chunks: string[] = [];
  for (let start = 0; start < cleaned.length; start += step) {
    const end = Math.min(start + safeMax, cleaned.length);
    chunks.push(cleaned.slice(start, end));
    if (end >= cleaned.length) break;
  }
  return chunks;
}

export function MaterialProcessor({ materialId, fileUrl, userId, onComplete }: MaterialProcessorProps) {
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const { toast } = useToast();

  const simulate = async () => {
    setProgress(25); await new Promise(r => setTimeout(r, 400));
    setProgress(50); await new Promise(r => setTimeout(r, 400));
    setProgress(75); await new Promise(r => setTimeout(r, 400));
    setProgress(100);
    toast({
      title: "Material processing simulation completed",
      description: "Ready to test AI flashcard generation once database schema is applied.",
    });
  };

  const realProcess = async () => {
    if (!fileUrl || !userId) {
      await simulate();
      return;
    }

    try {
      setProgress(8);

      // 1) Fetch and validate
      const res = await fetch(fileUrl, { mode: "cors" });
      if (!res.ok) {
        throw new Error(`Fetch failed (${res.status})`);
      }
      const ct = (res.headers.get("content-type") || "").toLowerCase();
      // Some storage gateways don't send a perfect content-type; warn but don't fail
      if (!ct.includes("pdf")) {
        console.warn("Non-PDF content-type:", ct);
      }

      const buf = await res.arrayBuffer();
      const bytes = new Uint8Array(buf);

      setProgress(18);

      // 2) Load PDF — prefer data (fewer CORS surprises), fallback to url
      let pdf: any;
      try {
        pdf = await pdfjsLib.getDocument({ data: bytes }).promise;
      } catch (e) {
        console.warn("PDF.js data load failed, retrying via url:", e);
        pdf = await pdfjsLib.getDocument({ url: fileUrl }).promise;
      }

      // 3) Extract text page-by-page
      setProgress(35);
      let fullText = "";
      const pageCap = Math.min(pdf.numPages ?? 1, 200); // safety cap
      for (let p = 1; p <= pageCap; p++) {
        const page = await pdf.getPage(p);
        const tc = await page.getTextContent();
        const text = (tc.items as any[]).map((it: any) => it?.str || "").join(" ");
        fullText += text + "\n";
        setProgress(Math.min(35 + Math.round((p / pageCap) * 30), 70));
      }

      // 4) Chunk (defensive)
      const chunks = chunkText(fullText || "");
      if (!chunks.length) {
        throw new Error("No text found in PDF (is it scanned images?)");
      }
      setProgress(82);

      // 5) Insert in batches (avoid oversized payloads)
      const rows = chunks.map((content, i) => ({
        material_id: materialId,
        user_id: userId,
        chunk_index: i,
        content,
        token_count: content.length,
      }));

      const BATCH = 200;
      for (let i = 0; i < rows.length; i += BATCH) {
        const slice = rows.slice(i, i + BATCH);
        const { error } = await supabase.from("material_chunks").insert(slice);
        if (error) throw error;
      }

      setProgress(100);
      toast({
        title: "Material processed",
        description: `Created ${chunks.length} chunks for AI generation.`,
      });
    } catch (err: any) {
      // Friendlier error mapping
      const msg = String(err?.message || err);
      let friendly = msg;

      if (msg.includes("Invalid array length")) {
        friendly =
          "PDF parse failed: the file may be invalid, expired, or not a PDF. Try reloading the Library and re-processing. If this persists, open the file URL to confirm it downloads as a PDF.";
      } else if (msg.startsWith("Fetch failed")) {
        friendly =
          `${msg}. The signed URL might be expired. Refresh the page to regenerate it and try again.`;
      }

      throw new Error(friendly);
    }
  };

  const processMaterial = async () => {
    setProcessing(true);
    setProgress(0);

    try {
      // Use REAL processing if fileUrl + userId present, else simulate
      if (fileUrl && userId) {
        await realProcess();
      } else {
        await simulate();
      }
      onComplete?.();
    } catch (error) {
      console.error('Error processing material:', error);
      toast({
        title: "Processing failed",
        description: error instanceof Error ? error.message : "Unknown error occurred",
        variant: "destructive"
      });
    } finally {
      setProcessing(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Material Processing</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground">
          Process this material to prepare it for AI flashcard generation.
          <br />
          {!fileUrl || !userId ? (
            <span className="text-xs text-orange-600">
              Debug: fileUrl={!!fileUrl}, userId={!!userId} - Running simulation mode
            </span>
          ) : (
            <span className="text-xs text-emerald-600">
              Using real PDF processing with PDF.js → material_chunks.
            </span>
          )}
        </p>
        
        {processing && (
          <div className="space-y-2">
            <Progress value={progress} />
            <p className="text-sm text-muted-foreground">
              Processing material... {progress}%
            </p>
          </div>
        )}
        
        <Button 
          onClick={processMaterial} 
          disabled={processing}
          className="w-full"
        >
          {processing ? 'Processing...' : (fileUrl && userId ? 'Process Material' : 'Simulate Material Processing')}
        </Button>
      </CardContent>
    </Card>
  );
}