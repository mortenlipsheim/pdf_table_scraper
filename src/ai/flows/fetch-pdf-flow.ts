
'use server';
/**
 * @fileOverview A flow for fetching a PDF from a URL.
 *
 * - fetchPdfFromUrl - Fetches a PDF from a URL and returns it as a data URI.
 * - FetchPdfFromUrlInput - The input type for the fetchPdfFromUrl function.
 * - FetchPdfFromUrlOutput - The return type for the fetchPdfFromUrl function.
 */

import { ai } from '@/ai/genkit';
import { z } from 'genkit';

const FetchPdfFromUrlInputSchema = z.object({
  url: z.string().url().describe('The URL of the PDF to fetch.'),
});
export type FetchPdfFromUrlInput = z.infer<typeof FetchPdfFromUrlInputSchema>;

const FetchPdfFromUrlOutputSchema = z.object({
  pdfDataUri: z.string().describe('The fetched PDF as a data URI.'),
});
export type FetchPdfFromUrlOutput = z.infer<typeof FetchPdfFromUrlOutputSchema>;

export async function fetchPdfFromUrl(input: FetchPdfFromUrlInput): Promise<FetchPdfFromUrlOutput> {
  return fetchPdfFromUrlFlow(input);
}

const fetchPdfFromUrlFlow = ai.defineFlow(
  {
    name: 'fetchPdfFromUrlFlow',
    inputSchema: FetchPdfFromUrlInputSchema,
    outputSchema: FetchPdfFromUrlOutputSchema,
  },
  async ({ url }) => {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Failed to fetch PDF from ${url}: ${response.statusText}`);
    }
    const pdfBuffer = await response.arrayBuffer();
    const base64Data = Buffer.from(pdfBuffer).toString('base64');
    
    return {
      pdfDataUri: `data:application/pdf;base64,${base64Data}`,
    };
  }
);
