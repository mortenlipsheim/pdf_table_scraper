'use server';
/**
 * @fileOverview A flow for extracting structured key-value data from specified regions of an image.
 *
 * - extractTextFromCutouts - Extracts key-value pairs from multiple cutout regions of an image.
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

const ExtractedPairSchema = z.object({
    key: z.string().describe("The identified label or key for the data point (e.g., 'Company Name', 'Invoice Number')."),
    value: z.string().describe("The extracted value corresponding to the key."),
});

const ExtractionSchema = z.object({
  pairs: z.array(ExtractedPairSchema).describe("An array of key-value pairs extracted from the cutout."),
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
        return { extractions: cutouts.map(() => ({ pairs: [] })) };
    }

    const base64Data = imageDataUri.split(',')[1];
    const imageBuffer = Buffer.from(base64Data, 'base64');
    const image = sharp(imageBuffer);
    const metadata = await image.metadata();

    const { width: imageWidth, height: imageHeight } = metadata;
    if (!imageWidth || !imageHeight) {
      throw new Error('Could not read image dimensions from provided data URI.');
    }

    const ocrPrompt = `You are an expert data extraction AI. Your task is to analyze the provided image snippet and extract all meaningful key-value pairs from it.

- Identify labels and their corresponding values.
- If there are data points without explicit labels, infer a logical key name (e.g., "Company Name", "Address", "VAT Number").
- Return the data as an array of JSON objects, where each object has a "key" and a "value" field.
- If no data can be extracted, return an empty array.
- Do not add any explanatory text, only the JSON output.

Example for an invoice header:
Input: An image containing "Invoice #INV-001, Date: 2024-01-15"
Output:
[
  { "key": "Invoice Number", "value": "INV-001" },
  { "key": "Date", "value": "2024-01-15" }
]
`;

    const extractions = await Promise.all(cutouts.map(async (cutout) => {
        try {
            const left = Math.round((cutout.x / 100) * imageWidth);
            const top = Math.round((cutout.y / 100) * imageHeight);
            const width = Math.round((cutout.width / 100) * imageWidth);
            const height = Math.round((cutout.height / 100) * imageHeight);
            
            // Final check to ensure calculated dimensions don't exceed image boundaries
            if (left + width > imageWidth || top + height > imageHeight || width <= 0 || height <= 0) {
                 console.warn("Skipping a cutout with invalid dimensions after calculation:", { left, top, width, height, imageWidth, imageHeight });
                 return { pairs: [{key: 'Error', value: 'Invalid cutout dimensions'}] };
            }

            const croppedImageBuffer = await image
              .extract({ left, top, width, height })
              .png()
              .toBuffer();

            const croppedImageDataUri = `data:image/png;base64,${croppedImageBuffer.toString('base64')}`;

            const { output } = await ai.generate({
                model: 'googleai/gemini-2.5-flash',
                prompt: [
                    {text: ocrPrompt},
                    {media: {url: croppedImageDataUri}}
                ],
                output: {
                    format: 'json',
                    schema: z.array(ExtractedPairSchema),
                }
            });
            
            return { pairs: output || [] };
        } catch (error) {
            console.error('Error during individual cutout processing:', error);
            const errorMessage = error instanceof Error ? error.message : String(error);
            return { pairs: [{key: 'Extraction Error', value: errorMessage}] };
        }
      })
    );

    return { extractions };
  }
);
