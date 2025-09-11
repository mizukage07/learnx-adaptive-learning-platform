// Vite-friendly PDF.js worker setup
import * as pdfjsLib from "pdfjs-dist";

// Use CDN worker for better compatibility
(pdfjsLib as any).GlobalWorkerOptions.workerSrc = `//cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.js`;

export { pdfjsLib };