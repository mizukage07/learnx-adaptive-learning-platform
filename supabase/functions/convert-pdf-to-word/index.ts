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

    const { materialId, filePath } = await req.json();

    if (!materialId || !filePath) {
      throw new Error('Material ID and file path are required');
    }

    console.log(`Converting PDF to Word for material: ${materialId}`);

    // Download PDF from storage
    const { data: pdfData, error: downloadError } = await supabase.storage
      .from('materials')
      .download(filePath);

    if (downloadError) {
      throw new Error(`Failed to download PDF: ${downloadError.message}`);
    }

    // Convert PDF to ArrayBuffer for processing
    const pdfArrayBuffer = await pdfData.arrayBuffer();

    // Use ConvertAPI service for PDF to Word conversion
    const convertApiKey = Deno.env.get('CONVERT_API_KEY');
    if (!convertApiKey) {
      throw new Error('ConvertAPI key not configured');
    }

    console.log('Starting PDF to Word conversion...');

    // Create FormData for the conversion request
    const formData = new FormData();
    formData.append('File', new Blob([pdfArrayBuffer]), 'document.pdf');

    const convertResponse = await fetch(`https://v2.convertapi.com/convert/pdf/to/docx?Secret=${convertApiKey}`, {
      method: 'POST',
      body: formData
    });

    if (!convertResponse.ok) {
      const errorText = await convertResponse.text();
      throw new Error(`Conversion failed: ${convertResponse.status} - ${errorText}`);
    }

    const convertResult = await convertResponse.json();
    
    if (!convertResult.Files || convertResult.Files.length === 0) {
      throw new Error('No converted file returned from API');
    }

    // Download the converted Word document
    const wordFileUrl = convertResult.Files[0].Url;
    const wordResponse = await fetch(wordFileUrl);
    
    if (!wordResponse.ok) {
      throw new Error('Failed to download converted Word document');
    }

    const wordBlob = await wordResponse.blob();

    // Generate new file path for Word document
    const originalFileName = filePath.split('/').pop()?.replace('.pdf', '') || 'document';
    const wordFileName = `${originalFileName}_converted.docx`;
    const wordFilePath = `materials/converted/${Date.now()}-${wordFileName}`;

    // Upload converted Word document to storage
    const { error: uploadError } = await supabase.storage
      .from('materials')
      .upload(wordFilePath, wordBlob, {
        contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      });

    if (uploadError) {
      throw new Error(`Failed to upload converted document: ${uploadError.message}`);
    }

    // Update material record with converted file info
    const { error: updateError } = await supabase
      .from('materials')
      .update({
        converted_file_path: wordFilePath,
        conversion_status: 'completed',
        processing_status: 'pending' // Reset to pending so it gets processed
      })
      .eq('id', materialId);

    if (updateError) {
      throw new Error(`Failed to update material record: ${updateError.message}`);
    }

    console.log(`PDF conversion completed for material: ${materialId}`);

    return new Response(
      JSON.stringify({
        success: true,
        convertedFilePath: wordFilePath,
        message: 'PDF converted to Word successfully'
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      }
    );

  } catch (error) {
    console.error('Error converting PDF to Word:', error);
    
    // Update material with error status if materialId exists
    try {
      const { materialId } = await req.json();
      if (materialId) {
        const supabase = createClient(
          Deno.env.get('SUPABASE_URL') ?? '',
          Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
        );
        
        await supabase
          .from('materials')
          .update({
            conversion_status: 'failed',
            processing_status: 'pending' // Allow fallback processing
          })
          .eq('id', materialId);
      }
    } catch (updateError) {
      console.error('Failed to update error status:', updateError);
    }

    return new Response(
      JSON.stringify({ 
        success: false, 
        error: error.message 
      }),
      {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      }
    );
  }
});