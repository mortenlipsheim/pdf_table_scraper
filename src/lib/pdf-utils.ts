
'use client';

import * as pdfjsLib from 'pdfjs-dist';

// Set up the worker source for pdf.js
// This is crucial for the library to work in a web environment.
// The URL is constructed to point to the copy of the worker script 
// that Next.js will serve from the node_modules directory.
if (typeof window !== 'undefined') {
  pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
    'pdfjs-dist/build/pdf.worker.min.mjs',
    import.meta.url,
  ).toString();
}

/**
 * Converts the first page of a PDF into an image data URI.
 * @param {object} input - The input object.
 * @param {string} input.pdfDataUri - The PDF file as a data URI.
 * @returns {Promise<{imageDataUri: string}>} A promise that resolves to an object containing the image data URI.
 */
export async function convertPdfToImage({ pdfDataUri }: { pdfDataUri: string }): Promise<{ imageDataUri: string }> {
  // Convert data URI to ArrayBuffer
  const pdfData = atob(pdfDataUri.substring(pdfDataUri.indexOf(',') + 1));
  const pdfBytes = new Uint8Array(pdfData.length);
  for (let i = 0; i < pdfData.length; i++) {
    pdfBytes[i] = pdfData.charCodeAt(i);
  }

  const loadingTask = pdfjsLib.getDocument(pdfBytes);
  const pdf = await loadingTask.promise;

  // Get the first page
  const page = await pdf.getPage(1);

  // Set a target width and calculate scale
  const targetWidth = 1200;
  const viewport = page.getViewport({ scale: 1 });
  const scale = targetWidth / viewport.width;
  const scaledViewport = page.getViewport({ scale });

  // Create a canvas element to render the page
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) {
    throw new Error('Could not get canvas context');
  }

  canvas.height = scaledViewport.height;
  canvas.width = scaledViewport.width;

  // Render the page onto the canvas
  const renderContext = {
    canvasContext: context,
    viewport: scaledViewport,
  };
  await page.render(renderContext).promise;

  // Get the image data from the canvas
  const imageDataUri = canvas.toDataURL('image/png');
  
  if (!imageDataUri || imageDataUri === 'data:,') {
      throw new Error('Failed to convert canvas to image data URI.');
  }

  return { imageDataUri };
}
