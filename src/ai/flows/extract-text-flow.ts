
'use server';
/**
 * @fileOverview A flow for extracting text from specified regions of an image.
 *
 * - extractTextFromCutouts - Extracts text from multiple cutout regions of an image.
 * - ExtractTextFromCutoutsInput - The input type for the extractTextFromCutouts function.
 * - ExtractTextFromCutoutsOutput - The return type for the extractTextFromCutouts function.
 */

import { ai } from '@/ai/genkit';
import { z } from 'genkit';
import sharp from 'sharp';

const CutoutSchema = z.object({
  x: z.number(),
  y: z.number(),
  width: z.number(),
  height: z.number(),
});

const ExtractTextFromCutoutsInputSchema = z.object({
  imageDataUri: z.string().describe("The source image as a data URI."),
  pdfDataUri: z.string().optional().describe("The source PDF as a data URI, used as a fallback."),
  cutouts: z.array(CutoutSchema).describe("An array of cutout regions to extract text from."),
});
export type ExtractTextFromCutoutsInput = z.infer<typeof ExtractTextFromCutoutsInputSchema>;

const ExtractionSchema = z.object({
  text: z.string().describe("The extracted text from the cutout."),
});

const ExtractTextFromCutoutsOutputSchema = z.object({
  extractions: z.array(ExtractionSchema),
});
export type ExtractTextFromCutoutsOutput = z.infer<typeof ExtractTextFromCutoutsOutputSchema>;


export async function extractTextFromCutouts(input: ExtractTextFromCutoutsInput): Promise<ExtractTextFromCutoutsOutput> {
  return extractTextFromCutoutsFlow(input);
}


const extractTextFromCutoutsFlow = ai.defineFlow(
  {
    name: 'extractTextFromCutoutsFlow',
    inputSchema: ExtractTextFromCutoutsInputSchema,
    outputSchema: ExtractTextFromCutoutsOutputSchema,
  },
  async ({ imageDataUri, cutouts }) => {
    // This flow now only works with images, as PDF conversion is client-side.
    if (!imageDataUri.startsWith('data:image/')) {
        console.error("extractTextFromCutoutsFlow received non-image data. This should not happen if client-side conversion is working.");
        return { extractions: cutouts.map(() => ({ text: "[Image processing failed: Invalid image data]" })) };
    }

    const base64Data = imageDataUri.split(',')[1];
    const imageBuffer = Buffer.from(base64Data, 'base64');
    const image = sharp(imageBuffer);
    const metadata = await image.metadata();

    const { width: imageWidth, height: imageHeight } = metadata;
    if (!imageWidth || !imageHeight) {
      throw new Error('Could not read image dimensions.');
    }

    const ocrPrompt = `You are an Optical Character Recognition (OCR) expert. 
Extract the text content from the provided image.
Return only the extracted text. Do not add any formatting or explanations.`;

    const extractions = await Promise.all(cutouts.map(async (cutout) => {
        const left = Math.round((cutout.x / 100) * imageWidth);
        const top = Math.round((cutout.y / 100) * imageHeight);
        const width = Math.round((cutout.width / 100) * imageWidth);
        const height = Math.round((cutout.height / 100) * imageHeight);

        // Clamp values to prevent "bad extract area" error
        const clampedLeft = Math.max(0, left);
        const clampedTop = Math.max(0, top);
        const clampedWidth = Math.min(width, imageWidth - clampedLeft);
        const clampedHeight = Math.min(height, imageHeight - clampedTop);
        
        if (clampedWidth <= 0 || clampedHeight <= 0) {
            console.warn("Skipping a cutout with zero or negative dimensions:", { left, top, width, height });
            return { text: "[Invalid cutout dimensions]" };
        }

        const croppedImageBuffer = await image
          .extract({
            left: clampedLeft,
            top: clampedTop,
            width: clampedWidth,
            height: clampedHeight,
          })
          .png()
          .toBuffer();

        const croppedImageDataUri = `data:image/png;base64,${croppedImageBuffer.toString('base64')}`;

        const {text} = await ai.generate({
            model: 'googleai/gemini-2.5-flash',
            prompt: [
                {text: ocrPrompt},
                {media: {url: croppedImageDataUri}}
            ],
        });
        
        return { text };
      })
    );

    return { extractions };
  }
);
