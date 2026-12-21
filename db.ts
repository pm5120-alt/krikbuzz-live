import "dotenv/config";
import pg from "pg";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
const url = process.env.DATABASE_URL;
if (process.env.RENDER && !url) throw Error("DATABASE_URL required");
const client = url
  ? new pg.Client({
      connectionString: url.replace("?sslmode=verify-full", ""),
      ssl: url.includes(".supabase.com")
        ? { ca: readFileSync("supabase.crt", "utf8") }
        : undefined,
    })
  : null;
const local = client ? null : new PGlite(process.env.DATA_DIR || "./data");
if (client) {
  client.on("error", () => process.exit(1));
  await client.connect();
}
export async function query<T = any>(
  sql: string,
  args: unknown[] = [],
): Promise<T[]> {
  return (
    client ? await client.query(sql, args) : await local!.query(sql, args)
  ).rows as T[];
}
const schema = readFileSync("schema.sql", "utf8");
if (client) await client.query(schema);
else await local!.exec("create schema if not exists krik;" + schema);
export async function lock() {
  return (
    !client ||
    (await query("select pg_try_advisory_lock(20261221) as leader"))[0].leader
  );
}
export async function close() {
  if (client) await client.end();
  else await local!.close();
}
