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
        // This is not an image, likely raw text or pdf data, which we can't process with cutouts.
        // Returning empty extractions as we cannot perform visual OCR.
        console.error("extractTextFromCutoutsFlow received non-image data. Cannot process cutouts.");
        return { extractions: cutouts.map(() => ({ text: "[Image processing failed]" })) };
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
        const croppedImageBuffer = await image
          .extract({
            left: Math.round((cutout.x / 100) * imageWidth),
            top: Math.round((cutout.y / 100) * imageHeight),
            width: Math.round((cutout.width / 100) * imageWidth),
            height: Math.round((cutout.height / 100) * imageHeight),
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
