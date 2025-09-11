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
    console.log('MaterialProcessor realProcess called:', { fileUrl: !!fileUrl, userId: !!userId });
    
    if (!fileUrl || !userId) {
      console.log('Falling back to simulation - missing:', { fileUrl: !fileUrl, userId: !userId });
      await simulate();
      return;
    }

    console.log('Starting real PDF processing...');
    
    // 1) Fetch file
    setProgress(10);
    const res = await fetch(fileUrl);
    const buf = await res.arrayBuffer();

    // 2) Extract text
    setProgress(35);
    const pdf = await pdfjsLib.getDocument({ data: buf }).promise;
    let fullText = "";
    console.log(`Processing PDF with ${pdf.numPages} pages...`);
    
    for (let p = 1; p <= pdf.numPages; p++) {
      const page = await pdf.getPage(p);
      const tc = await page.getTextContent();
      const text = (tc.items as any[]).map((it: any) => it.str).join(" ");
      fullText += text + "\n";
      setProgress(Math.min(35 + Math.round((p / pdf.numPages) * 30), 70)); // up to ~70%
    }

    console.log(`Extracted ${fullText.length} characters from PDF`);

    // 3) Chunk
    const chunks = chunkText(fullText);
    setProgress(80);
    console.log(`Created ${chunks.length} chunks`);

    // 4) Insert rows into material_chunks
    const rows = chunks.map((content, i) => ({
      material_id: materialId,
      user_id: userId,
      chunk_index: i,
      content,
      token_count: content.length,
    }));

    try {
      console.log('Inserting chunks into database...', { count: rows.length, materialId, userId });
      const { error } = await supabase.from("material_chunks").insert(rows);
      if (error) {
        console.error('Database insertion error:', error);
        throw new Error(`Failed to save chunks: ${error.message}`);
      }
      console.log('Successfully inserted chunks into material_chunks');
    } catch (err) {
      console.error("Failed to insert into material_chunks:", err);
      toast({
        title: "Database Error",
        description: err instanceof Error ? err.message : "Failed to save processed chunks",
        variant: "destructive"
      });
      throw err;
    }

    setProgress(100);
    toast({
      title: "Material processed",
      description: `Created ${chunks.length} chunks for AI generation.`,
    });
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