/**
 * Updates demo user and assignment names to Moroccan names.
 * Run: npm run db:migrate-names
 */
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";

const DB_PATH = path.join(process.cwd(), "data", "solarops.db");

const USER_NAMES = [
  ["youssef@solarops.com", "Youssef El Amrani"],
  ["nadia@solarops.com", "Nadia El Fassi"],
  ["mehdi@solarops.com", "Mehdi Alaoui"],
  ["salma@solarops.com", "Salma Idrissi"],
  ["karim@solarops.com", "Karim Tazi"],
];

const ASSIGNMENT_NAMES = [
  ["Marcus Chen", "Mehdi Alaoui"],
  ["Elena Vasquez", "Salma Idrissi"],
  ["James Okonkwo", "Karim Tazi"],
  ["Sofia Ramirez", "Hanane El Ouazzani"],
  ["Alex Admin", "Youssef El Amrani"],
  ["Olivia Operator", "Nadia El Fassi"],
];

if (!fs.existsSync(DB_PATH)) {
  console.error("No database found. Start the app first to create data/solarops.db");
  process.exit(1);
}

const db = new DatabaseSync(DB_PATH);

const updateUser = db.prepare("UPDATE users SET name = ? WHERE email = ?");
for (const [email, name] of USER_NAMES) {
  updateUser.run(name, email);
}

const updateTicket = db.prepare(
  "UPDATE maintenance_tickets SET assigned_to = ? WHERE assigned_to = ?",
);
const updateTask = db.prepare(
  "UPDATE technician_tasks SET technician_name = ? WHERE technician_name = ?",
);
for (const [oldName, newName] of ASSIGNMENT_NAMES) {
  updateTicket.run(newName, oldName);
  updateTask.run(newName, oldName);
}

db.close();
console.log("Updated user and assignment names to Moroccan names.");
