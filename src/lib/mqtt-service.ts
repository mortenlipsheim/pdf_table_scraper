
import mqtt from 'mqtt';
import type { MqttClient } from 'mqtt';

let client: MqttClient | null = null;

const getMqttClient = (): Promise<MqttClient> => {
  return new Promise((resolve, reject) => {
    if (client && client.connected) {
      return resolve(client);
    }

    const host = process.env.MQTT_HOST;
    const port = process.env.MQTT_PORT;
    const user = process.env.MQTT_USER;
    const password = process.env.MQTT_PASSWORD;

    if (!host || !port || !user || !password) {
      console.error("MQTT environment variables not set.");
      return reject(new Error("MQTT environment variables not set."));
    }

    const clientInstance = mqtt.connect({
      host,
      port: parseInt(port, 10),
      username: user,
      password: password,
      protocol: 'mqtt',
      reconnectPeriod: 1000, // ms
      connectTimeout: 30 * 1000, // ms
    });

    clientInstance.on('connect', () => {
      console.log('Successfully connected to MQTT broker.');
      client = clientInstance;
      resolve(clientInstance);
    });

    clientInstance.on('error', (err) => {
      console.error('MQTT connection error:', err);
      clientInstance.end();
      client = null;
      reject(err);
    });
    
    clientInstance.on('close', () => {
      console.log('MQTT connection closed.');
      client = null;
    });
  });
};

export const publish = async (topic: string, message: string): Promise<void> => {
  try {
    const mqttClient = await getMqttClient();
    await mqttClient.publishAsync(topic, message);
    console.log(`Published to ${topic}: ${message}`);
  } catch (error) {
    console.error(`Failed to publish to ${topic}:`, error);
    // Depending on the use case, you might want to re-throw the error
    throw error;
  }
};

export const disconnect = async (): Promise<void> => {
  if (client) {
    await client.endAsync();
    client = null;
    console.log('Disconnected from MQTT broker.');
  }
};
