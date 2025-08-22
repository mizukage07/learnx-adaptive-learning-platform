import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.7.1';
import * as pdfjsLib from 'https://esm.sh/pdfjs-dist@4.8.69';

// Configure PDF.js worker for server environment
pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://unpkg.com/pdfjs-dist@4.8.69/build/pdf.worker.min.js';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );

    const { materialId } = await req.json();

    if (!materialId) {
      throw new Error('Material ID is required');
    }

    // Get material details
    const { data: material, error: materialError } = await supabase
      .from('materials')
      .select('*')
      .eq('id', materialId)
      .single();

    if (materialError) throw materialError;

    // Download file from storage
    const { data: fileData, error: downloadError } = await supabase.storage
      .from('materials')
      .download(material.file_path);

    if (downloadError) throw downloadError;

    let extractedText = '';
    let wordCount = 0;

    // Extract text based on file type
    if (material.file_type === 'application/pdf') {
      extractedText = await extractPdfText(fileData);
    } else if (material.file_type?.includes('text/') || material.file_type === 'application/rtf') {
      extractedText = await fileData.text();
    } else if (material.file_type?.includes('application/vnd.openxmlformats-officedocument.wordprocessingml.document')) {
      // For Word documents - would need mammoth.js in a real implementation
      extractedText = 'Word document processing not implemented in edge function yet';
    }

    if (extractedText) {
      wordCount = extractedText.split(/\s+/).filter(word => word.length > 0).length;
    }

    // Generate AI summary and key concepts
    const aiSummary = await generateAISummary(extractedText);
    const keyConcepts = await extractKeyConcepts(extractedText);

    // Update material with extracted content
    const { error: updateError } = await supabase
      .from('materials')
      .update({
        extracted_text: extractedText,
        word_count: wordCount,
        ai_summary: aiSummary,
        key_concepts: keyConcepts,
        processing_status: 'completed'
      })
      .eq('id', materialId);

    if (updateError) throw updateError;

    return new Response(
      JSON.stringify({
        success: true,
        extractedText,
        wordCount,
        aiSummary,
        keyConcepts
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      }
    );

  } catch (error) {
    console.error('Error processing material:', error);
    return new Response(
      JSON.stringify({ error: error.message }),
      {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      }
    );
  }
});

async function extractPdfText(fileData: Blob): Promise<string> {
  try {
    const arrayBuffer = await fileData.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    
    let fullText = '';
    
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const textContent = await page.getTextContent();
      const pageText = textContent.items
        .map((item: any) => item.str)
        .join(' ');
      fullText += pageText + '\n\n';
    }
    
    return fullText.trim();
  } catch (error) {
    console.error('Error extracting PDF text:', error);
    return '';
  }
}

async function generateAISummary(text: string): Promise<string> {
  if (!text || text.length < 100) return '';
  
  try {
    const openAIKey = Deno.env.get('OPENAI_API_KEY');
    if (!openAIKey) return '';

    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${openAIKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        messages: [
          {
            role: 'system',
            content: 'You are a helpful assistant that creates concise, informative summaries of academic materials. Focus on key points, main concepts, and important details. Keep the summary under 200 words.'
          },
          {
            role: 'user',
            content: `Please summarize the following text:\n\n${text.substring(0, 8000)}`
          }
        ],
        temperature: 0.3,
        max_tokens: 300
      }),
    });

    const data = await response.json();
    return data.choices?.[0]?.message?.content || '';
  } catch (error) {
    console.error('Error generating AI summary:', error);
    return '';
  }
}

async function extractKeyConcepts(text: string): Promise<string[]> {
  if (!text || text.length < 100) return [];
  
  try {
    const openAIKey = Deno.env.get('OPENAI_API_KEY');
    if (!openAIKey) return [];

    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${openAIKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        messages: [
          {
            role: 'system',
            content: 'Extract the key concepts, terms, and topics from the following text. Return them as a JSON array of strings. Focus on important academic concepts, technical terms, and main topics. Maximum 15 concepts.'
          },
          {
            role: 'user',
            content: `Extract key concepts from:\n\n${text.substring(0, 6000)}`
          }
        ],
        temperature: 0.1,
        max_tokens: 200
      }),
    });

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content || '[]';
    
    try {
      return JSON.parse(content);
    } catch {
      // If JSON parsing fails, extract concepts manually
      const concepts = content.split('\n')
        .filter(line => line.trim())
        .map(line => line.replace(/^[•\-\*\d\.]/, '').trim())
        .filter(concept => concept.length > 0)
        .slice(0, 15);
      return concepts;
    }
  } catch (error) {
    console.error('Error extracting key concepts:', error);
    return [];
  }
}