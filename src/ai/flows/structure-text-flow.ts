
'use server';
/**
 * @fileOverview An AI flow for structuring raw text into a table format.
 *
 * - structureText - Takes raw text and a prompt to structure it into JSON.
 * - StructureTextInput - The input type for the structureText function.
 * - StructureTextOutput - The return type for the structureText function.
 */

import { ai } from '@/ai/genkit';
import { z } from 'genkit';

const TableRowSchema = z.record(z.string(), z.any()).describe("An object representing a single row in the table. Keys are column headers.");

const StructureTextOutputSchema = z.object({
  rows: z.array(TableRowSchema).describe("An array of objects, where each object represents a row in the structured table."),
});
export type StructureTextOutput = z.infer<typeof StructureTextOutputSchema>;


const StructureTextInputSchema = z.object({
  rawText: z.string().describe('The raw text extracted from a document cutout.'),
  prompt: z.string().describe('A user-provided prompt describing how to structure the text.'),
});
export type StructureTextInput = z.infer<typeof StructureTextInputSchema>;

export async function structureText(input: StructureTextInput): Promise<StructureTextOutput> {
  return structureTextFlow(input);
}

const structuringPrompt = ai.definePrompt({
    name: 'structuringPrompt',
    input: { schema: StructureTextInputSchema },
    output: { schema: StructureTextOutputSchema },
    prompt: `You are an expert data extraction agent. Your task is to analyze the provided raw text and structure it into a table format (an array of JSON objects) based on the user's prompt.

    User's Prompt:
    "{{prompt}}"
    
    Raw Text to Analyze:
    ---
    {{rawText}}
    ---

    Analyze the text and the user's prompt carefully. Identify the columns and rows. Some values might apply to multiple rows (like a single price for all items). Ensure each object in the output array represents a single, complete row with all its corresponding columns.
    `,
});


const structureTextFlow = ai.defineFlow(
  {
    name: 'structureTextFlow',
    inputSchema: StructureTextInputSchema,
    outputSchema: StructureTextOutputSchema,
  },
  async (input) => {
     if (!process.env.GEMINI_API_KEY) {
        throw new Error("GEMINI_API_KEY environment variable not set.");
     }
    const { output } = await structuringPrompt(input);
    if (!output) {
      return { rows: [] };
    }
    return output;
  }
);
