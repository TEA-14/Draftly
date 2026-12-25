import { mkdirSync } from "node:fs";
import { Pool } from "pg";
export type Database = {
  query: (sql: string, params?: any[]) => Promise<{ rows: any[] }>;
  close: () => Promise<void>;
};

export async function database(
  url?: string,
  memory = false,
): Promise<Database> {
  if (url) {
    const connection = new URL(url);
    if (connection.searchParams.get("sslmode") === "require")
      connection.searchParams.set("sslmode", "verify-full");
    const pool = new Pool({
      connectionString: connection.href,
      max: 5,
      connectionTimeoutMillis: 15000,
    });
    pool.on("error", () => console.error("Database pool disconnected"));
    return {
      query: (sql, params) => pool.query(sql, params),
      close: () => pool.end(),
    };
  }
  if (!memory && process.env.NODE_ENV === "production")
    throw Error("Set DATABASE_URL before starting production");
  const { PGlite } = await import("@electric-sql/pglite");
  if (!memory) mkdirSync(".local", { recursive: true });
  const engine = new PGlite(memory ? "memory://" : ".local/db");
  return {
    query: (sql, params) => engine.query(sql, params),
    close: () => engine.close(),
  };
}
export async function initialize(db: Database) {
  for (const sql of [
    `CREATE TABLE IF NOT EXISTS draftly_users (id text PRIMARY KEY, name text NOT NULL)`,
    `INSERT INTO draftly_users VALUES ('alex','Alex Morgan'),('sara','Sara Ahmed'),('james','James Wilson') ON CONFLICT DO NOTHING`,
    `CREATE TABLE IF NOT EXISTS draftly_spaces (id uuid PRIMARY KEY, created timestamptz DEFAULT now())`,
    `CREATE TABLE IF NOT EXISTS draftly_docs (
 id uuid PRIMARY KEY, space uuid NOT NULL REFERENCES draftly_spaces ON DELETE CASCADE,
 owner text NOT NULL REFERENCES draftly_users, title varchar(120) NOT NULL,
 content jsonb NOT NULL, updated timestamptz NOT NULL DEFAULT now(),version int NOT NULL DEFAULT 1)`,
    `CREATE INDEX IF NOT EXISTS draftly_recent ON draftly_docs(space,updated DESC)`,
    `CREATE TABLE IF NOT EXISTS draftly_access (
 doc uuid REFERENCES draftly_docs ON DELETE CASCADE, member text REFERENCES draftly_users,
 role text NOT NULL CHECK(role IN ('viewer','editor')), PRIMARY KEY(doc,member))`,
  ])
    await db.query(sql);
}
