import dotenv from "dotenv";
dotenv.config();

import pg from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "@shared/schema";

if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL must be set. Did you forget to provision a database?",
  );
}

// SSL is only required for managed providers (e.g. Neon, RDS).
// For a local Postgres we want it off.
const url = process.env.DATABASE_URL;
const needsSsl = /sslmode=require/.test(url) || /\.neon\.tech/i.test(url);

export const pool = new pg.Pool({
  connectionString: url,
  ssl: needsSsl ? { rejectUnauthorized: false } : false,
  max: 10,
});

pool.on("error", (err) => {
  // Log but don't crash; node-postgres surfaces idle-client errors here.
  console.error("[db] pool error:", err.message);
});

export const db = drizzle(pool, { schema });
