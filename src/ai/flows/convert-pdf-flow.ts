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
    
    try {
      const result = await convert(pageToConvertAsImage, { responseType: "base64" });

      // The result might be an object { base64: '...' } or just the string.
      const imageBase64 = result && typeof result === 'object' && result.base64 ? result.base64 : result;

      if (!imageBase64 || typeof imageBase64 !== 'string' || imageBase64.length === 0) {
          console.error("Conversion result was empty or invalid:", result);
          throw new Error('Failed to convert PDF to image or conversion resulted in empty image.');
      }

      return {
          imageDataUri: `data:image/png;base64,${imageBase64}`
      };
    } catch (error) {
        console.error("Error during PDF to image conversion:", error);
        throw new Error(`PDF to image conversion failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
);
