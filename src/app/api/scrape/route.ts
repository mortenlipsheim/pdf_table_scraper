
import { NextResponse } from 'next/server';
import { getDocuments } from '@/lib/document-actions';
import { fetchPdfFromUrl } from '@/ai/flows/fetch-pdf-flow';
import { extractValuesFromPdfCutouts } from '@/lib/pdf-utils';
import * as mqtt from '@/lib/mqtt-service';
import { isToday } from 'date-fns';
import { toZonedTime, format } from 'date-fns-tz';

export const dynamic = 'force-dynamic';

// Helper to check if it's time to run a schedule
const isTimeToRun = (schedule: { time: string; weekdays: string[]; isFirstDayOfMonth: boolean; isLastDayOfMonth: boolean; }): boolean => {
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const now = toZonedTime(new Date(), timeZone);
    
    const [scheduledHour, scheduledMinute] = schedule.time.split(':').map(Number);

    // Check if the current time matches the scheduled time (within a 5-minute window to be safe)
    const currentHour = now.getHours();
    const currentMinute = now.getMinutes();
    if (currentHour !== scheduledHour || Math.abs(currentMinute - scheduledMinute) > 4) {
        return false;
    }

    const currentDayOfWeek = format(now, 'E').slice(0, 3); // Mon, Tue, etc.
    const isFirstDay = now.getDate() === 1;
    const isLastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() === now.getDate();

    // Check weekday schedule
    const isScheduledWeekday = schedule.weekdays.includes(currentDayOfWeek);

    // Check month-day schedule
    const isScheduledMonthDay = (schedule.isFirstDayOfMonth && isFirstDay) || (schedule.isLastDayOfMonth && isLastDay);

    // Run if it's a scheduled weekday OR a scheduled month day
    if (isScheduledWeekday || isScheduledMonthDay) {
        return true;
    }

    return false;
};


export async function GET() {
  console.log('Scraping job started...');
  try {
    const documents = await getDocuments();
    let jobsProcessed = 0;

    for (const doc of documents) {
      if (isTimeToRun(doc.schedule)) {
        console.log(`Processing document: ${doc.name}`);
        try {
          // 1. Fetch PDF
          if (!doc.pdfUrl) continue;
          const { pdfDataUri } = await fetchPdfFromUrl({ url: doc.pdfUrl });
          if (!pdfDataUri) continue;
          
          // 2. Extract Values
          const { extractedCutouts } = await extractValuesFromPdfCutouts({
            pdfDataUri,
            cutouts: doc.cutouts,
            documentName: doc.name,
          });

          // 3. Publish to MQTT
          for (const cutoutData of extractedCutouts) {
            for (const valueData of cutoutData.values) {
              const originalConfig = doc.extractedData
                .flatMap(ec => ec.values)
                .find(v => v.value === valueData.value); // This matching is weak, but best we can do
              
              if (originalConfig && originalConfig.publish && originalConfig.topic) {
                await mqtt.publish(originalConfig.topic, valueData.value);
              }
            }
          }
          jobsProcessed++;
        } catch (error) {
          console.error(`Error processing document ${doc.name}:`, error);
        }
      }
    }

    // Disconnect MQTT client after all jobs are done
    await mqtt.disconnect();

    console.log(`Scraping job finished. Processed ${jobsProcessed} documents.`);
    return NextResponse.json({ message: `Scraping job finished. Processed ${jobsProcessed} documents.` });
  } catch (error) {
    console.error('Scraping job failed:', error);
    await mqtt.disconnect();
    return NextResponse.json({ error: 'Scraping job failed' }, { status: 500 });
  }
}
