import * as pdfjsLib from 'pdfjs-dist';

// Point to the worker that ships with your installed pdfjs-dist (5.4.54)
pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();