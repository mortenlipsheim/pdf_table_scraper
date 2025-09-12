'use server';
/**
 * @fileOverview A flow for converting a PDF to an image.
 *
 * - convertPdfToImage - Converts the first page of a PDF to a PNG image.
 * - ConvertPdfToImageInput - The input type for the convertPdfToImage function.
 * - ConvertPdfToImageOutput - The return type for the convertPdfToImage function.
 */

import { ai } from '@/ai/genkit';
import { z } from 'genkit';
import { fromBuffer } from 'pdf2pic';

const ConvertPdfToImageInputSchema = z.object({
  pdfDataUri: z.string().describe(
    "A PDF file as a data URI that must include a MIME type and use Base64 encoding. Expected format: 'data:application/pdf;base64,<encoded_data>'."
  ),
});
export type ConvertPdfToImageInput = z.infer<typeof ConvertPdfToImageInputSchema>;

const ConvertPdfToImageOutputSchema = z.object({
  imageDataUri: z.string().describe('The converted PNG image as a data URI.'),
});
export type ConvertPdfToImageOutput = z.infer<typeof ConvertPdfToImageOutputSchema>;

export async function convertPdfToImage(input: ConvertPdfToImageInput): Promise<ConvertPdfToImageOutput> {
  return convertPdfToImageFlow(input);
}

const convertPdfToImageFlow = ai.defineFlow(
  {
    name: 'convertPdfToImageFlow',
    inputSchema: ConvertPdfToImageInputSchema,
    outputSchema: ConvertPdfToImageOutputSchema,
  },
  async (input) => {
    const { pdfDataUri } = input;
    const base64Data = pdfDataUri.substring(pdfDataUri.indexOf(',') + 1);
    const pdfBuffer = Buffer.from(base64Data, 'base64');
    
    const options = {
        density: 100,
        saveFilename: "untitled",
        savePath: "/tmp",
        format: "png",
        width: 1200,
        height: 1600
      };

    const convert = fromBuffer(pdfBuffer, options);
    const pageToConvertAsImage = 1;
    const result = await convert(pageToConvertAsImage, { responseType: "base64" });

    if (!result || typeof result.base64 !== 'string' || result.base64.length === 0) {
        throw new Error('Failed to convert PDF to image or conversion resulted in empty image.');
    }

    return {
        imageDataUri: `data:image/png;base64,${result.base64}`
    };
  }
);
