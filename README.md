# Firebase Studio

This is a NextJS starter in Firebase Studio.

To get started, take a look at src/app/page.tsx.

## Environment Configuration for Scheduled Scraping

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
