import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.7.1';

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

    const { materialId, extractedText: clientExtractedText } = await req.json();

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

    // Download file from storage for non-PDF text extraction
    let fileData = null;
    let downloadError = null;
    
    try {
      const result = await supabase.storage
        .from('materials')
        .download(material.file_path);
      
      fileData = result.data;
      downloadError = result.error;
    } catch (error) {
      console.log('File download failed, will use client-provided text only');
    }

    let extractedText = clientExtractedText || '';
    let wordCount = 0;

    // If no client-provided text, try server-side extraction for non-PDF files
    if (!extractedText && fileData && !downloadError) {
      if (material.file_type?.includes('text/') || material.file_type === 'application/rtf') {
        try {
          extractedText = await fileData.text();
        } catch (error) {
          console.error('Error extracting text:', error);
        }
      }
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

// PDF text extraction is now handled on the client-side
// This function is no longer needed

async function generateAISummary(text: string): Promise<string> {
  if (!text || text.trim().length < 50) {
    console.log('Text too short for summary generation');
    return '';
  }
  
  try {
    const openAIKey = Deno.env.get('OPENAI_API_KEY');
    if (!openAIKey) {
      console.error('OpenAI API key not configured');
      return '';
    }

    console.log(`Generating summary for text of length: ${text.length}`);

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
            content: 'You are a helpful assistant that creates concise, informative summaries of academic materials. Focus on key points, main concepts, and important details. Keep the summary under 200 words and make it engaging and easy to understand.'
          },
          {
            role: 'user',
            content: `Please create a comprehensive summary of the following text:\n\n${text.substring(0, 12000)}`
          }
        ],
        temperature: 0.3,
        max_tokens: 350
      }),
    });

    if (!response.ok) {
      const errorData = await response.json();
      console.error('OpenAI API error:', response.status, errorData);
      return '';
    }

    const data = await response.json();
    const summary = data.choices?.[0]?.message?.content || '';
    
    console.log(`Generated summary of length: ${summary.length}`);
    return summary;
  } catch (error) {
    console.error('Error generating AI summary:', error);
    return '';
  }
}

async function extractKeyConcepts(text: string): Promise<string[]> {
  if (!text || text.trim().length < 50) {
    console.log('Text too short for key concept extraction');
    return [];
  }
  
  try {
    const openAIKey = Deno.env.get('OPENAI_API_KEY');
    if (!openAIKey) {
      console.error('OpenAI API key not configured');
      return [];
    }

    console.log(`Extracting key concepts from text of length: ${text.length}`);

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
            content: 'Extract the most important key concepts, terms, and topics from the following text. Return exactly 8-12 concepts as a JSON array of strings. Focus on academic concepts, technical terms, main topics, and important ideas. Each concept should be 1-4 words maximum.'
          },
          {
            role: 'user',
            content: `Extract key concepts from this text:\n\n${text.substring(0, 8000)}`
          }
        ],
        temperature: 0.1,
        max_tokens: 300
      }),
    });

    if (!response.ok) {
      const errorData = await response.json();
      console.error('OpenAI API error for concepts:', response.status, errorData);
      return [];
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content || '[]';
    
    try {
      const concepts = JSON.parse(content);
      if (Array.isArray(concepts)) {
        const validConcepts = concepts
          .filter(concept => typeof concept === 'string' && concept.trim().length > 0)
          .map(concept => concept.trim())
          .slice(0, 12);
        
        console.log(`Extracted ${validConcepts.length} key concepts`);
        return validConcepts;
      }
    } catch (parseError) {
      console.log('JSON parse failed, trying manual extraction');
      // Fallback: extract concepts manually if JSON parsing fails
      const lines = content.split('\n')
        .map(line => line.replace(/^[•\-\*\d\.\[\]\"\']/g, '').trim())
        .filter(line => line.length > 0 && line.length < 50)
        .slice(0, 12);
      
      console.log(`Manually extracted ${lines.length} key concepts`);
      return lines;
    }
    
    return [];
  } catch (error) {
    console.error('Error extracting key concepts:', error);
    return [];
  }
}