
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
    x: number;
    y: number;
    width: number;
    height: number;
};

export type ExtractedTable = {
    headers: string[];
    rows: string[][];
};

type ExtractTablesFromPdfCutoutsInput = {
    pdfDataUri: string;
    cutouts: Cutout[];
};


type ExtractTablesFromPdfCutoutsOutput = {
    tables: ExtractedTable[];
};

/**
 * Extracts tables from specified regions of a PDF's first page using coordinate-based logic.
 * This is a non-AI, client-side implementation using pdf.js.
 */
export async function extractTablesFromPdfCutouts(input: ExtractTablesFromPdfCutoutsInput): Promise<ExtractTablesFromPdfCutoutsOutput> {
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
    const pageTextItems = textContent.items.map(item => {
        if (!('transform' in item) || !('str' in item)) return null;
        // The coordinates from getTextContent are in PDF point units.
        // We need to transform them to the scaled viewport coordinates to match the cutouts.
        const tx = pdfjsLib.Util.transform(scaledViewport.transform, item.transform);
        return {
            text: item.str,
            x: tx[4],
            y: tx[5],
            height: item.height,
            width: item.width,
        };
    }).filter(item => item !== null && item.text.trim() !== '') as {text: string, x: number, y: number, height: number, width: number}[];


    const tables: ExtractedTable[] = cutouts.map(cutout => {
        const [x1, y1, x2, y2] = [
            (cutout.x / 100) * scaledViewport.width,
            (cutout.y / 100) * scaledViewport.height,
            ((cutout.x + cutout.width) / 100) * scaledViewport.width,
            ((cutout.y + cutout.height) / 100) * scaledViewport.height,
        ];
        
        // Filter items within the current cutout
        const cutoutItems = pageTextItems.filter(item => {
            const itemX = item.x;
            const itemY = item.y;
            return itemX >= x1 && itemX <= x2 && itemY >= y1 && itemY <= y2;
        });

        if (cutoutItems.length === 0) {
          return { headers: [], rows: [] };
        }

        // Group items by row (based on Y coordinate) with a tolerance
        const rowMap = new Map<number, typeof cutoutItems>();
        cutoutItems.sort((a, b) => a.y - b.y).forEach(item => {
            let found = false;
            // A larger tolerance helps group items on the same line
            const tolerance = item.height * 0.5; 
            for (const key of rowMap.keys()) {
                if (Math.abs(key - item.y) < tolerance) { 
                    const row = rowMap.get(key)!
                    row.push(item);
                    row.sort((a,b) => a.x - b.x); // Keep items in row sorted by x
                    found = true;
                    break;
                }
            }
            if (!found) {
                rowMap.set(item.y, [item]);
            }
        });

        // Sort rows by Y coordinate
        const sortedRows = Array.from(rowMap.values()).sort((a, b) => a[0].y - b[0].y);

        if (sortedRows.length === 0) {
          return { headers: [], rows: [] };
        }

        // First sorted row is the header
        const headerRowItems = sortedRows[0];
        const headers = headerRowItems.map(item => item.text);
        
        // Define column boundaries based on header starting positions
        const columnStarts = headerRowItems.map(item => item.x);
        
        // Process data rows
        const dataRows: string[][] = sortedRows.slice(1).map(rowItems => {
            const row = new Array(headers.length).fill('');
            rowItems.forEach(item => {
                // Find the correct column by checking which header start the item's x falls after
                let colIndex = -1;
                // A small tolerance to the left can help with alignment issues
                const xTolerance = 5; 
                for(let i = columnStarts.length - 1; i >= 0; i--) {
                    if (item.x >= columnStarts[i] - xTolerance) {
                        colIndex = i;
                        break;
                    }
                }

                if (colIndex !== -1) {
                    // Append text in case a cell has multiple text items
                    row[colIndex] = (row[colIndex] + ' ' + item.text).trim();
                }
            });
            return row;
        });

        return { headers, rows: dataRows };
    });

    return { tables };
}
