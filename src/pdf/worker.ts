// Vite-friendly PDF.js worker setup
import * as pdfjsLib from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

// Use local worker for stability
(pdfjsLib as any).GlobalWorkerOptions.workerSrc = workerUrl;

export { pdfjsLib };