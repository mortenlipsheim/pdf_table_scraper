# **App Name**: PDF Table Scraper

## Core Features:

- PDF to Image Conversion: Convert PDF documents from provided URLs to images for easier processing and data extraction.
- Cutout Definition: Define one or more cutouts (crops) on the converted image, each representing a table to be scraped. Save cutout definitions to local storage.
- Table to Text Extraction: Extract text data from the defined cutouts (table regions) in the image using OCR to refine text detection from images, even when structure is unclear.
- Scheduling and Interval Definition: Define a scraping schedule, including time intervals, weekdays, and days of the month to automate the data extraction process.
- MQTT Topic Suggestion: Suggest a default MQTT topic for each scraped table using text from the document and allow users to customize these topics. Store connection and authentication data to .env.local
- MQTT Data Transmission: Automatically send the extracted table data via MQTT to the specified topic at the defined interval. Data pushed to MQTT is the original text from the document
- Multi-Language Support: Implement multi-language support for the UI, automatically detecting and setting the language from the user's browser settings, falling back to a default language specified in the .env.local file. Store the translations as JSON files.

## Style Guidelines:

- Primary color: White (#FFFFFF) for the card background and a light gray (#F7F7F7) for the general page background, creating a clean and modern look.
- Secondary color: A subtle gray (#E5E7EB) for input fields and borders, providing a soft contrast.
- Accent color: Dark blue (#1E293B) for primary actions like buttons and important UI elements, ensuring they stand out.
- Body and headline font: 'Roboto', sans-serif, for a clear and readable text.
- Font sizes: Use a consistent hierarchy, with larger sizes for titles and smaller sizes for descriptions.
- Use simple and clear icons from a library like FontAwesome to represent different actions and states.
- Implement a modular layout with clear separation between sections using padding and margins.
- Use cards to group related elements, providing a contained and organized structure.