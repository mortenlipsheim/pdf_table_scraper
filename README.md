
# Firebase Studio

This is a NextJS starter in Firebase Studio.

To get started, take a look at src/app/page.tsx.

## Environment Configuration for MQTT

For the scheduled scraping functionality to work, you must create a `.env.local` file in the root of your project. This file should contain the connection details for your MQTT broker.

Create a file named `.env.local` and add the following variables, replacing the placeholder values with your actual credentials:

```
# .env.local
# MQTT Broker Details for scheduled scraping
MQTT_HOST="your-broker-address"
MQTT_PORT="1883"
MQTT_USER="your-username"
MQTT_PASSWORD="your-password"
```

## Setting Up Scheduled Scraping (Cron Job)

This application uses an API endpoint to trigger the scraping process. To automate this, you need to set up a cron job that sends a `GET` request to this endpoint on a regular basis (e.g., every 5 minutes).

**API Endpoint:** `/api/scrape`

You can use a service like [cron-job.org](https://cron-job.org/), [GitHub Actions](https://docs.github.com/en/actions/using-workflows/events-that-trigger-workflows#schedule), or your hosting provider's cron job feature to schedule these requests.

### Example using `curl`

Your cron job command would look something like this:

```bash
curl -X GET "https://<your-app-url>/api/scrape"
```

Replace `<your-app-url>` with the public URL of your deployed application.

The app's backend logic will check the schedules for all configured documents and only perform the scraping and MQTT publishing if the current time matches a document's defined schedule. Setting the cron job to run every 5 minutes is a safe interval to ensure schedules are not missed.
```
