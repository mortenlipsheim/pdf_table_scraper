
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

type Cutout = {
    x: number;
    y: number;
    width: number;
    height: number;
};

type ExtractTextFromPdfCutoutsInput = {
    pdfDataUri: string;
    cutouts: Cutout[];
};

type ExtractedTextData = {
    text: string;
};

type ExtractTextFromPdfCutoutsOutput = {
    extractions: ExtractedTextData[];
};

/**
 * Extracts text from specified regions of a PDF's first page.
 * This is a non-AI, client-side implementation using pdf.js.
 */
export async function extractTextFromPdfCutouts(input: ExtractTextFromPdfCutoutsInput): Promise<ExtractTextFromPdfCutoutsOutput> {
    const { pdfDataUri, cutouts } = input;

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

    const extractions: ExtractedTextData[] = cutouts.map(cutout => {
        const [x1, y1, x2, y2] = [
            (cutout.x / 100) * scaledViewport.width,
            (cutout.y / 100) * scaledViewport.height,
            ((cutout.x + cutout.width) / 100) * scaledViewport.width,
            ((cutout.y + cutout.height) / 100) * scaledViewport.height,
        ];
        
        let extractedText = '';
        for (const item of textContent.items) {
            // The coordinates from getTextContent are in PDF point units.
            // We need to transform them using the viewport's transform matrix.
            const tx = pdfjsLib.Util.transform(scaledViewport.transform, item.transform);
            
            // Heuristic to check if the center of the text item is within the cutout box.
            const itemX = tx[4];
            const itemY = tx[5];
            
            if (itemX >= x1 && itemX <= x2 && itemY >= y1 && itemY <= y2) {
                 extractedText += item.str + ' ';
            }
        }
        return { text: extractedText.trim() };
    });

    return { extractions };
}
