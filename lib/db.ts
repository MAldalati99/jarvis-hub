import { neon, type NeonQueryFunction } from "@neondatabase/serverless";

let client: NeonQueryFunction<false, false> | null = null;

export function sql() {
  if (!client) {
    const url = process.env.DATABASE_URL ?? process.env.POSTGRES_URL;
    if (!url) {
      throw new Error(
        "No database connected. In Vercel, open Storage and connect a Neon database to this project.",
      );
    }
    client = neon(url);
  }
  return client;
}

// Tables are created on first use, so there is no separate setup step.
let ready: Promise<void> | null = null;

export function ensureSchema(): Promise<void> {
  if (!ready) {
    ready = createTables().catch((err) => {
      ready = null; // try again on the next request
      throw err;
    });
  }
  return ready;
}

async function createTables() {
  const db = sql();
  await db`
    CREATE TABLE IF NOT EXISTS commands (
      id          SERIAL PRIMARY KEY,
      text        TEXT NOT NULL,
      source      TEXT NOT NULL CHECK (source IN ('voice', 'text')),
      status      TEXT NOT NULL CHECK (status IN ('planning', 'awaiting_approval', 'approved', 'rejected', 'failed')),
      plan        JSONB,
      error       TEXT,
      created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
      decided_at  TIMESTAMPTZ
    )`;
  await db`
    CREATE TABLE IF NOT EXISTS approvals (
      id          SERIAL PRIMARY KEY,
      command_id  INTEGER NOT NULL REFERENCES commands(id),
      decision    TEXT NOT NULL CHECK (decision IN ('approved', 'rejected')),
      decided_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
      user_agent  TEXT
    )`;
  await db`
    CREATE TABLE IF NOT EXISTS audit_log (
      id          BIGSERIAL PRIMARY KEY,
      at          TIMESTAMPTZ NOT NULL DEFAULT now(),
      actor       TEXT NOT NULL,
      event       TEXT NOT NULL,
      command_id  INTEGER REFERENCES commands(id),
      detail      JSONB
    )`;
  await db`
    CREATE TABLE IF NOT EXISTS token_log (
      id             BIGSERIAL PRIMARY KEY,
      at             TIMESTAMPTZ NOT NULL DEFAULT now(),
      agent          TEXT NOT NULL,
      job            TEXT NOT NULL,
      command_id     INTEGER REFERENCES commands(id),
      model          TEXT NOT NULL,
      tier           TEXT NOT NULL CHECK (tier IN ('fast', 'strong')),
      input_tokens   INTEGER NOT NULL,
      output_tokens  INTEGER NOT NULL
    )`;
  await db`CREATE INDEX IF NOT EXISTS token_log_at_idx ON token_log (at)`;
  await db`CREATE INDEX IF NOT EXISTS commands_created_idx ON commands (created_at DESC)`;
}

export async function audit(
  actor: string,
  event: string,
  commandId: number | null,
  detail: Record<string, unknown> = {},
) {
  await sql()`
    INSERT INTO audit_log (actor, event, command_id, detail)
    VALUES (${actor}, ${event}, ${commandId}, ${JSON.stringify(detail)}::jsonb)`;
}

export async function logTokens(entry: {
  agent: string;
  job: string;
  commandId: number | null;
  model: string;
  tier: "fast" | "strong";
  inputTokens: number;
  outputTokens: number;
}) {
  await sql()`
    INSERT INTO token_log (agent, job, command_id, model, tier, input_tokens, output_tokens)
    VALUES (${entry.agent}, ${entry.job}, ${entry.commandId}, ${entry.model}, ${entry.tier},
            ${entry.inputTokens}, ${entry.outputTokens})`;
}

export function timeZone() {
  return process.env.JARVIS_TIMEZONE || "Asia/Dubai";
}
