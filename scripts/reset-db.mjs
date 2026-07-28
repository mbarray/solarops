import fs from "node:fs";
import path from "node:path";

const dbPath = path.join(process.cwd(), "data", "solarops.db");

if (fs.existsSync(dbPath)) {
  fs.unlinkSync(dbPath);
  console.log("Deleted", dbPath);
} else {
  console.log("No database file found — nothing to reset.");
}

console.log("Restart the dev server to re-seed demo data.");
