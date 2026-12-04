import fs from "node:fs";
import path from "node:path";
import { createClient, type Client } from "@libsql/client";
import { drizzle, type LibSQLDatabase } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import * as schema from "./schema";
import { seedInitialData } from "./seed-data";

export function resolveDatabaseUrl(): string {
  if (process.env.DATABASE_URL) {
    return process.env.DATABASE_URL;
  }
  if (process.env.VERCEL === "1") {
    return "file:/tmp/cineview-cinema.db";
  }
  return "file:./data/cinema.db";
}

function ensureLocalParentDir(dbUrl: string) {
  if (!dbUrl.startsWith("file:")) {
    return;
  }
  const filePath = dbUrl.slice("file:".length);
  const resolved = path.isAbsolute(filePath)
    ? filePath
    : path.resolve(process.cwd(), filePath);
  const dir = path.dirname(resolved);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

type GlobalDbState = {
  client?: Client;
  db?: LibSQLDatabase<typeof schema>;
  readyPromise?: Promise<void>;
  dbUrl?: string;
};

const globalForDb = globalThis as unknown as {
  __cineviewDbState?: GlobalDbState;
};

function getState(): GlobalDbState {
  if (!globalForDb.__cineviewDbState) {
    globalForDb.__cineviewDbState = {};
  }
  return globalForDb.__cineviewDbState;
}

export function getDb(): { client: Client; db: LibSQLDatabase<typeof schema> } {
  const state = getState();
  const url = resolveDatabaseUrl();
  if (!state.client || !state.db || state.dbUrl !== url) {
    ensureLocalParentDir(url);
    state.client = createClient({
      url,
      authToken: process.env.DATABASE_AUTH_TOKEN,
    });
    state.db = drizzle(state.client, { schema });
    state.dbUrl = url;
    state.readyPromise = undefined;
  }
  return { client: state.client, db: state.db };
}

export async function ensureDbReady(): Promise<LibSQLDatabase<typeof schema>> {
  const state = getState();
  const { client, db } = getDb();

  if (!state.readyPromise) {
    state.readyPromise = (async () => {
      await client.execute("PRAGMA foreign_keys = ON;");
      const tableCheck = await client.execute(
        "SELECT name FROM sqlite_master WHERE type='table' AND name='cities';"
      );
      if (tableCheck.rows.length === 0) {
        const migrationsFolder = path.join(process.cwd(), "drizzle");
        await migrate(db, { migrationsFolder });
      }
      await seedInitialData(db, { reset: false });
    })().catch((err) => {
      state.readyPromise = undefined;
      throw err;
    });
  }

  await state.readyPromise;
  return db;
}

export async function resetDemoDatabase(): Promise<LibSQLDatabase<typeof schema>> {
  const db = await ensureDbReady();
  await seedInitialData(db, { reset: true });
  return db;
}
