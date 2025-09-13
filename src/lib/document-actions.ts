
'use server';

import fs from 'fs/promises';
import path from 'path';
import { z } from 'zod';
import { Cutout, ExtractedCutout } from './pdf-utils';

const ScheduleSchema = z.object({
  time: z.string(),
  weekdays: z.array(z.string()),
  isFirstDayOfMonth: z.boolean(),
  isLastDayOfMonth: z.boolean(),
});

const DocumentConfigSchema = z.object({
  id: z.string(),
  name: z.string(),
  pdfUrl: z.string(),
  pdfDataUri: z.string().nullable(),
  imageUrl: z.string().nullable(),
  cutouts: z.array(z.any()), // Not strictly validating Cutout type for simplicity
  extractedData: z.array(z.any()), // Not strictly validating ExtractedCutout
  schedule: ScheduleSchema,
});

export type DocumentConfig = z.infer<typeof DocumentConfigSchema>;

const dbPath = path.resolve(process.cwd(), 'src/lib/documents.json');

async function ensureDbFile() {
  try {
    await fs.access(dbPath);
  } catch (error) {
    // If the file doesn't exist, create it with an empty array
    await fs.writeFile(dbPath, JSON.stringify([], null, 2), 'utf8');
  }
}

/**
 * Retrieves all document configurations.
 */
export async function getDocuments(): Promise<DocumentConfig[]> {
  await ensureDbFile();
  try {
    const fileContent = await fs.readFile(dbPath, 'utf-8');
    const documents = JSON.parse(fileContent);
    // Validate the structure
    const parsed = z.array(DocumentConfigSchema).safeParse(documents);
    if (!parsed.success) {
      console.error("Invalid document structure in documents.json:", parsed.error);
      // If validation fails, it might be safer to return an empty array
      // or attempt to fix the data, depending on requirements.
      return [];
    }
    return parsed.data;
  } catch (error) {
    console.error("Error reading documents file:", error);
    return [];
  }
}

/**
 * Saves all document configurations, overwriting the existing file.
 */
export async function saveDocuments(documents: DocumentConfig[]): Promise<void> {
  await ensureDbFile();
  try {
    const parsed = z.array(DocumentConfigSchema).safeParse(documents);
    if (!parsed.success) {
      console.error("Attempted to save invalid document data:", parsed.error.format());
      throw new Error("Attempted to save invalid document data.");
    }
    const data = JSON.stringify(documents, null, 2);
    await fs.writeFile(dbPath, data, 'utf-8');
  } catch (error) {
    console.error("Error saving documents file:", error);
    throw new Error("Failed to save documents.");
  }
}
