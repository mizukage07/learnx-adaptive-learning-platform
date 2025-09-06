import * as pdfjsLib from 'pdfjs-dist';
// Let Vite copy the worker and give us a URL string
// @ts-ignore - if needed, add a *.mjs?url module declaration
import workerSrc from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

// Point to the worker that ships with your installed pdfjs-dist (5.4.54)
pdfjsLib.GlobalWorkerOptions.workerSrc = workerSrc;