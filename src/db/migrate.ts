import path from "node:path";
import { migrate } from "drizzle-orm/libsql/migrator";
import { getDb } from "./index";

async function main() {
  const { client, db } = getDb();
  await client.execute("PRAGMA foreign_keys = ON;");
  const migrationsFolder = path.resolve(process.cwd(), "drizzle");
  await migrate(db, { migrationsFolder });
  console.log("Database migrations applied.");
  client.close();
}

main().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});
