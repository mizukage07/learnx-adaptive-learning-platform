// Vite-friendly PDF.js worker bootstrap
// eslint-disable-next-line
// @ts-ignore
import workerUrl from "pdfjs-dist/build/pdf.worker.min.js?url";
import * as pdfjsLib from "pdfjs-dist";

(pdfjsLib as any).GlobalWorkerOptions.workerSrc = workerUrl;

export { pdfjsLib };