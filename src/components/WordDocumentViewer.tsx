import { useState, useEffect } from 'react';
import * as mammoth from 'mammoth';
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Download, Volume2, Pause, Loader2 } from "lucide-react";

interface WordDocumentViewerProps {
  fileUrl: string;
  fileName: string;
  onTextToSpeech?: (text: string) => void;
  onDownload?: () => void;
  isPlaying?: boolean;
  onStopSpeech?: () => void;
}

const WordDocumentViewer = ({
  fileUrl,
  fileName,
  onTextToSpeech,
  onDownload,
  isPlaying,
  onStopSpeech
}: WordDocumentViewerProps) => {
  const [htmlContent, setHtmlContent] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>('');
  const [extractedText, setExtractedText] = useState<string>('');

  useEffect(() => {
    convertDocumentToHtml();
  }, [fileUrl]);

  const convertDocumentToHtml = async () => {
    try {
      setLoading(true);
      setError('');

      // Fetch the document as blob
      const response = await fetch(fileUrl);
      const arrayBuffer = await response.arrayBuffer();

      // Convert using mammoth.js
      const result = await mammoth.convertToHtml({ arrayBuffer });
      
      setHtmlContent(result.value);
      
      // Extract plain text for TTS
      const tempDiv = document.createElement('div');
      tempDiv.innerHTML = result.value;
      const plainText = tempDiv.textContent || tempDiv.innerText || '';
      setExtractedText(plainText);

      // Log any messages from mammoth
      if (result.messages.length > 0) {
        console.log('Conversion messages:', result.messages);
      }

    } catch (err) {
      console.error('Error converting document:', err);
      setError('Failed to convert document. This file may be corrupted or in an unsupported format.');
    } finally {
      setLoading(false);
    }
  };

  const handleTextToSpeech = () => {
    if (onTextToSpeech && extractedText) {
      onTextToSpeech(extractedText);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="flex items-center gap-2">
          <Loader2 className="w-6 h-6 animate-spin" />
          <span>Converting document...</span>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center h-full p-8 text-center">
        <div className="text-destructive text-lg mb-4">Document Conversion Failed</div>
        <p className="text-muted-foreground mb-6">{error}</p>
        <Button onClick={onDownload} variant="outline">
          <Download className="w-4 h-4 mr-2" />
          Download Original File
        </Button>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col">
      <div className="flex items-center justify-between p-4 border-b">
        <h3 className="font-semibold">Word Document View</h3>
        <div className="flex items-center gap-2">
          {onTextToSpeech && extractedText && (
            <Button
              size="sm"
              variant="outline"
              onClick={isPlaying ? onStopSpeech : handleTextToSpeech}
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
          )}
          {onDownload && (
            <Button size="sm" variant="outline" onClick={onDownload}>
              <Download className="w-4 h-4 mr-2" />
              Download
            </Button>
          )}
        </div>
      </div>

      <ScrollArea className="flex-1 p-6">
        <div 
          className="max-w-none prose prose-sm dark:prose-invert"
          dangerouslySetInnerHTML={{ __html: htmlContent }}
          style={{
            color: 'inherit',
            lineHeight: '1.6'
          }}
        />
      </ScrollArea>
    </div>
  );
};

export default WordDocumentViewer;