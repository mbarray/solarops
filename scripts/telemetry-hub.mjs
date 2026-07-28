/**
 * Telemetry hub: MQTT ingestion + WebSocket broadcast
 *
 * - Subscribes to MQTT topic solarops/stations/+/telemetry
 * - Forwards payloads to Next.js POST /api/telemetry
 * - Broadcasts accepted events to WebSocket clients on port 3001
 */
import mqtt from "mqtt";
import { WebSocketServer } from "ws";

const API_URL = process.env.SOLAROPS_API_URL ?? "http://127.0.0.1:3000/api/telemetry";
const MQTT_URL = process.env.MQTT_URL ?? "mqtt://test.mosquitto.org:1883";
const MQTT_TOPIC = process.env.MQTT_TOPIC ?? "solarops/stations/+/telemetry";
const WS_PORT = Number(process.env.TELEMETRY_WS_PORT ?? 3001);

const wss = new WebSocketServer({ port: WS_PORT });
const clients = new Set();

wss.on("connection", (ws) => {
  clients.add(ws);
  ws.send(
    JSON.stringify({
      type: "connected",
      message: "SolarOps telemetry stream",
      mqtt_topic: MQTT_TOPIC,
    }),
  );
  ws.on("close", () => clients.delete(ws));
});

function broadcast(data) {
  const payload = JSON.stringify(data);
  for (const client of clients) {
    if (client.readyState === 1) client.send(payload);
  }
}

async function forwardTelemetry(payload) {
  try {
    const res = await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const err = await res.text();
      console.error(`[telemetry] API ${res.status}:`, err);
      return null;
    }

    const data = await res.json();
    return data.events ?? [];
  } catch (err) {
    console.error(
      "[telemetry] API unreachable — is `npm run dev` running?",
      err.cause?.code ?? err.message,
    );
    return null;
  }
}

console.log(`[telemetry] WebSocket server on ws://localhost:${WS_PORT}`);
console.log(`[telemetry] Forwarding to ${API_URL}`);

const mqttClient = mqtt.connect(MQTT_URL, {
  clientId: `solarops-hub-${Math.random().toString(16).slice(2, 8)}`,
  reconnectPeriod: 5000,
});

mqttClient.on("connect", () => {
  console.log(`[telemetry] MQTT connected → ${MQTT_URL}`);
  mqttClient.subscribe(MQTT_TOPIC, (err) => {
    if (err) console.error("[telemetry] MQTT subscribe error:", err);
    else console.log(`[telemetry] Subscribed to ${MQTT_TOPIC}`);
  });
});

mqttClient.on("message", async (_topic, buffer) => {
  try {
    let payload;
    try {
      payload = JSON.parse(buffer.toString());
    } catch {
      console.error("[telemetry] Invalid MQTT JSON");
      return;
    }

    const events = await forwardTelemetry(payload);
    if (events) {
      for (const event of events) {
        broadcast(event);
        console.log(
          `[telemetry] ${event.station_name}: ${event.power_output_kw} kW → ${clients.size} client(s)`,
        );
      }
    }
  } catch (err) {
    console.error("[telemetry] Message handler error:", err.message);
  }
});

mqttClient.on("error", (err) => console.error("[telemetry] MQTT error:", err.message));

// Allow direct POST to hub for testing (optional HTTP bridge)
import { createServer } from "node:http";

const httpServer = createServer(async (req, res) => {
  if (req.method === "POST" && req.url === "/ingest") {
    let body = "";
    for await (const chunk of req) body += chunk;
    try {
      const payload = JSON.parse(body);
      const events = await forwardTelemetry(payload);
      if (events) {
        for (const event of events) broadcast(event);
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: true, events }));
      } else {
        res.writeHead(502);
        res.end(JSON.stringify({ error: "API forward failed" }));
      }
    } catch {
      res.writeHead(400);
      res.end(JSON.stringify({ error: "Invalid JSON" }));
    }
    return;
  }
  res.writeHead(404);
  res.end();
});

httpServer.listen(WS_PORT + 1, () => {
  console.log(`[telemetry] HTTP ingest bridge on http://localhost:${WS_PORT + 1}/ingest`);
});
