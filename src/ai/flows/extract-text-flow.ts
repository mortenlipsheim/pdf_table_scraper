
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
    if (!imageDataUri.startsWith('data:image/')) {
        console.error("extractTextFromCutoutsFlow received non-image data URI.");
        return { extractions: cutouts.map(() => ({ text: "[Image processing failed: Invalid image data]" })) };
    }

    const base64Data = imageDataUri.split(',')[1];
    const imageBuffer = Buffer.from(base64Data, 'base64');
    const image = sharp(imageBuffer);
    const metadata = await image.metadata();

    const { width: imageWidth, height: imageHeight } = metadata;
    if (!imageWidth || !imageHeight) {
      throw new Error('Could not read image dimensions from provided data URI.');
    }

    const ocrPrompt = `You are an Optical Character Recognition (OCR) expert. 
Extract the text content from the provided image.
Return only the extracted text. Do not add any formatting or explanations.`;

    const extractions = await Promise.all(cutouts.map(async (cutout) => {
        try {
            // Ensure percentages are within bounds
            const safeCutout = {
                x: Math.max(0, Math.min(100, cutout.x)),
                y: Math.max(0, Math.min(100, cutout.y)),
                width: Math.max(0, Math.min(100 - cutout.x, cutout.width)),
                height: Math.max(0, Math.min(100 - cutout.y, cutout.height)),
            };

            const left = Math.round((safeCutout.x / 100) * imageWidth);
            const top = Math.round((safeCutout.y / 100) * imageHeight);
            const width = Math.round((safeCutout.width / 100) * imageWidth);
            const height = Math.round((safeCutout.height / 100) * imageHeight);
            
            // Final check to ensure calculated dimensions don't exceed image boundaries
            if (left + width > imageWidth || top + height > imageHeight || width <= 0 || height <= 0) {
                 console.warn("Skipping a cutout with invalid dimensions after calculation:", { left, top, width, height, imageWidth, imageHeight });
                 return { text: "[Invalid cutout dimensions]" };
            }

            const croppedImageBuffer = await image
              .extract({ left, top, width, height })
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
            
            return { text: text || "[OCR returned no text]" };
        } catch (error) {
            console.error('Error during individual cutout processing:', error);
            return { text: "[Extraction Error]" };
        }
      })
    );

    return { extractions };
  }
);
