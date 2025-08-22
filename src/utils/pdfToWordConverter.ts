import * as pdfjsLib from 'pdfjs-dist';
import { Document, Packer, Paragraph, TextRun, HeadingLevel } from 'docx';
import { supabase } from '@/integrations/supabase/client';

// Initialize PDF.js with local worker - use absolute URL to avoid Vite import issues
pdfjsLib.GlobalWorkerOptions.workerSrc = `${window.location.origin}/pdf.worker.min.js`;

export interface ConversionResult {
  success: boolean;
  convertedFilePath?: string;
  error?: string;
}

export async function convertPdfToWord(
  materialId: string,
  pdfFilePath: string,
  originalFileName: string
): Promise<ConversionResult> {
  try {
    console.log(`Starting PDF to Word conversion for material: ${materialId}`);
    
    // Download PDF from storage
    const { data: pdfData, error: downloadError } = await supabase.storage
      .from('materials')
      .download(pdfFilePath);

    if (downloadError) {
      throw new Error(`Failed to download PDF: ${downloadError.message}`);
    }

    // Convert PDF to ArrayBuffer
    const pdfArrayBuffer = await pdfData.arrayBuffer();

    // Load PDF document
    const loadingTask = pdfjsLib.getDocument({ data: pdfArrayBuffer });
    const pdfDocument = await loadingTask.promise;

    console.log(`PDF loaded, pages: ${pdfDocument.numPages}`);

    // Extract text from all pages
    const textContent: string[] = [];
    
    for (let pageNum = 1; pageNum <= pdfDocument.numPages; pageNum++) {
      const page = await pdfDocument.getPage(pageNum);
      const content = await page.getTextContent();
      
      // Process text items and maintain some structure
      let pageText = '';
      let lastY = 0;
      
      content.items.forEach((item: any) => {
        if ('str' in item) {
          // Add line break if we moved significantly up/down (new line/paragraph)
          if (lastY !== 0 && Math.abs(item.transform[5] - lastY) > 5) {
            pageText += '\n';
          }
          
          pageText += item.str;
          
          // Add space if there's a gap between words
          if (item.hasEOL) {
            pageText += '\n';
          } else {
            pageText += ' ';
          }
          
          lastY = item.transform[5];
        }
      });
      
      textContent.push(pageText.trim());
    }

    // Join all pages with page breaks
    const fullText = textContent.join('\n\n--- Page Break ---\n\n');

    // Create Word document
    const doc = new Document({
      sections: [{
        properties: {},
        children: [
          // Title
          new Paragraph({
            text: originalFileName.replace('.pdf', ''),
            heading: HeadingLevel.TITLE,
          }),
          
          // Content paragraphs
          ...createParagraphsFromText(fullText)
        ],
      }],
    });

    // Generate Word document buffer
    const wordBuffer = await Packer.toBuffer(doc);

    // Generate new file path for Word document
    const wordFileName = `${originalFileName.replace('.pdf', '')}_converted.docx`;
    const wordFilePath = `materials/converted/${Date.now()}-${wordFileName}`;

    // Upload converted Word document to storage
    const { error: uploadError } = await supabase.storage
      .from('materials')
      .upload(wordFilePath, wordBuffer, {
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
        conversion_status: 'completed'
      })
      .eq('id', materialId);

    if (updateError) {
      throw new Error(`Failed to update material record: ${updateError.message}`);
    }

    console.log(`PDF conversion completed for material: ${materialId}`);

    return {
      success: true,
      convertedFilePath: wordFilePath
    };

  } catch (error) {
    console.error('Error converting PDF to Word:', error);
    
    // Update material with error status
    try {
      await supabase
        .from('materials')
        .update({
          conversion_status: 'failed'
        })
        .eq('id', materialId);
    } catch (updateError) {
      console.error('Failed to update error status:', updateError);
    }

    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error occurred'
    };
  }
}

function createParagraphsFromText(text: string): Paragraph[] {
  const lines = text.split('\n');
  const paragraphs: Paragraph[] = [];
  
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    
    if (line === '') {
      // Skip empty lines but add spacing
      continue;
    }
    
    if (line === '--- Page Break ---') {
      // Add page break indicator
      paragraphs.push(new Paragraph({
        children: [
          new TextRun({
            text: '--- Page Break ---',
            italics: true,
            color: '666666'
          })
        ]
      }));
      continue;
    }
    
    // Check if line looks like a heading (short, possibly all caps, etc.)
    const isHeading = line.length < 100 && 
                     (line === line.toUpperCase() || 
                      /^[A-Z][A-Za-z\s]+:?$/.test(line) ||
                      /^\d+\.?\s+[A-Z]/.test(line));
    
    if (isHeading) {
      paragraphs.push(new Paragraph({
        text: line,
        heading: HeadingLevel.HEADING_2,
      }));
    } else {
      paragraphs.push(new Paragraph({
        children: [new TextRun({ text: line })]
      }));
    }
  }
  
  return paragraphs;
}