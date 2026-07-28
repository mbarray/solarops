/**
 * Updates demo user emails to match Moroccan names.
 * Run: npm run db:migrate-emails
 */
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";

const DB_PATH = path.join(process.cwd(), "data", "solarops.db");

const EMAIL_UPDATES = [
  ["admin@solarops.com", "youssef@solarops.com"],
  ["operator@solarops.com", "nadia@solarops.com"],
  ["marcus@solarops.com", "mehdi@solarops.com"],
  ["elena@solarops.com", "salma@solarops.com"],
  ["james@solarops.com", "karim@solarops.com"],
];

if (!fs.existsSync(DB_PATH)) {
  console.error("No database found. Start the app first to create data/solarops.db");
  process.exit(1);
}

const db = new DatabaseSync(DB_PATH);
const update = db.prepare("UPDATE users SET email = ? WHERE email = ?");

for (const [oldEmail, newEmail] of EMAIL_UPDATES) {
  const result = update.run(newEmail, oldEmail);
  if (result.changes > 0) {
    console.log(`${oldEmail} → ${newEmail}`);
  }
}

db.close();
console.log("Updated user emails to match Moroccan names.");
