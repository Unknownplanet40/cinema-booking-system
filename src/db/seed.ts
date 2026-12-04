import { getDb } from "./index";
import { seedInitialData } from "./seed-data";

async function main() {
  const reset = process.argv.includes("--reset");
  const { client, db } = getDb();
  await client.execute("PRAGMA foreign_keys = ON;");
  const result = await seedInitialData(db, { reset });
  if (result.seeded) {
    console.log(reset ? "Database reset and seeded." : "Database seeded.");
  } else {
    console.log("Database already contains data. Skipping seed (pass --reset to overwrite).");
  }
  client.close();
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
