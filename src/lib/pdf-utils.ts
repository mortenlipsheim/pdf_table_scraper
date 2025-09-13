
'use client';

import * as pdfjsLib from 'pdfjs-dist';

// Set up the worker source for pdf.js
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
  const pdfData = atob(pdfDataUri.substring(pdfDataUri.indexOf(',') + 1));
  const pdfBytes = new Uint8Array(pdfData.length);
  for (let i = 0; i < pdfData.length; i++) {
    pdfBytes[i] = pdfData.charCodeAt(i);
  }

  const loadingTask = pdfjsLib.getDocument(pdfBytes);
  const pdf = await loadingTask.promise;

  const page = await pdf.getPage(1);

  const targetWidth = 1200;
  const viewport = page.getViewport({ scale: 1 });
  const scale = targetWidth / viewport.width;
  const scaledViewport = page.getViewport({ scale });

  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) {
    throw new Error('Could not get canvas context');
  }

  canvas.height = scaledViewport.height;
  canvas.width = scaledViewport.width;

  const renderContext = {
    canvasContext: context,
    viewport: scaledViewport,
  };
  await page.render(renderContext).promise;

  const imageDataUri = canvas.toDataURL('image/png');
  
  if (!imageDataUri || imageDataUri === 'data:,') {
      throw new Error('Failed to convert canvas to image data URI.');
  }

  return { imageDataUri };
}

export type Cutout = {
    id: string;
    name: string;
    x: number;
    y: number;
    width: number;
    height: number;
};

// Represents a single extracted value and its configurable topic
export type ExtractedValue = {
  id: string; // Unique ID for React key
  value: string;
  topic: string;
  publish: boolean;
};

// Represents all values extracted from a single cutout
export type ExtractedCutout = {
    cutoutIndex: number;
    values: ExtractedValue[];
};

type ExtractValuesFromPdfCutoutsInput = {
    pdfDataUri: string;
    cutouts: Cutout[];
    documentName: string;
};


type ExtractValuesFromPdfCutoutsOutput = {
    extractedCutouts: ExtractedCutout[];
};

/**
 * Extracts a flat list of text values from specified regions of a PDF's first page.
 * This is a non-AI, client-side implementation using pdf.js.
 */
export async function extractValuesFromPdfCutouts(input: ExtractValuesFromPdfCutoutsInput): Promise<ExtractValuesFromPdfCutoutsOutput> {
    const { pdfDataUri, cutouts, documentName } = input;

    const pdfData = atob(pdfDataUri.substring(pdfDataUri.indexOf(',') + 1));
    const pdfBytes = new Uint8Array(pdfData.length);
    for (let i = 0; i < pdfData.length; i++) {
        pdfBytes[i] = pdfData.charCodeAt(i);
    }

    const loadingTask = pdfjsLib.getDocument(pdfBytes);
    const pdf = await loadingTask.promise;
    const page = await pdf.getPage(1);
    
    // Get the viewport to match the displayed image size
    const targetWidth = 1200;
    const viewport = page.getViewport({ scale: 1 });
    const scale = targetWidth / viewport.width;
    const scaledViewport = page.getViewport({ scale });

    const textContent = await page.getTextContent();
    const pageTextItems = textContent.items.map(item => {
        if (!('transform' in item) || !('str' in item)) return null;
        const tx = pdfjsLib.Util.transform(scaledViewport.transform, item.transform);
        return {
            text: item.str,
            x: tx[4],
            y: tx[5],
        };
    }).filter(item => item !== null && item.text.trim() !== '') as {text: string, x: number, y: number}[];

    const docNameSlug = documentName.replace(/\s+/g, '-').toLowerCase();

    const extractedCutouts: ExtractedCutout[] = cutouts.map((cutout, cutoutIndex) => {
        const [x1, y1, x2, y2] = [
            (cutout.x / 100) * scaledViewport.width,
            (cutout.y / 100) * scaledViewport.height,
            ((cutout.x + cutout.width) / 100) * scaledViewport.width,
            ((cutout.y + cutout.height) / 100) * scaledViewport.height,
        ];
        
        const cutoutNameSlug = cutout.name.replace(/\s+/g, '-').toLowerCase();
        
        // Filter items within the current cutout
        const cutoutItems = pageTextItems
          .filter(item => item.x >= x1 && item.x <= x2 && item.y >= y1 && item.y <= y2)
          .sort((a,b) => a.y - b.y || a.x - b.x); // Sort by y then x

        let cellCounter = 0;
        const values: ExtractedValue[] = cutoutItems.flatMap(item => {
          // Rule: If a string contains a space and looks like it could be multiple numbers, split it.
          const potentialValues = item.text.includes(' ') ? item.text.split(/\s+/).filter(s => s) : [item.text];
          
          return potentialValues.map(val => {
            const cellIndex = ++cellCounter;
            return {
              id: `${cutout.id}-${cellIndex}`,
              value: val,
              topic: `${docNameSlug}/${cutoutNameSlug}/cell-${cellIndex}`,
              publish: false,
            };
          });
        });

        return {
          cutoutIndex,
          values,
        };
    });

    return { extractedCutouts };
}

    
