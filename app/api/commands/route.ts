import { NextResponse } from "next/server";
import { withErrors } from "@/lib/http";
import { audit, ensureSchema, sql } from "@/lib/db";
import { planCommand } from "@/lib/planner";

export const maxDuration = 60;

export const GET = withErrors(async () => {
  await ensureSchema();
  const rows = await sql()`
    SELECT id, text, source, status, plan, error, created_at, decided_at
    FROM commands ORDER BY created_at DESC LIMIT 30`;
  return NextResponse.json({ commands: rows });
});

export const POST = withErrors(async (request: Request) => {
  await ensureSchema();
  const body = (await request.json().catch(() => ({}))) as { text?: unknown; source?: unknown };
  const text = typeof body.text === "string" ? body.text.trim() : "";
  const source = body.source === "voice" ? "voice" : "text";

  if (!text) return NextResponse.json({ error: "Say or type a command first." }, { status: 400 });
  if (text.length > 2000) {
    return NextResponse.json({ error: "Command is too long (2000 characters max)." }, { status: 400 });
  }

  const [row] = await sql()`
    INSERT INTO commands (text, source, status) VALUES (${text}, ${source}, 'planning')
    RETURNING id`;
  const id = row.id as number;
  await audit("user", "command_received", id, { source, text });

  try {
    const plan = await planCommand(id, text);
    await sql()`
      UPDATE commands SET plan = ${JSON.stringify(plan)}::jsonb, status = 'awaiting_approval'
      WHERE id = ${id}`;
    await audit("planner", "plan_created", id, { jobs: plan.jobs.length, model: plan.planner_model });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Planning failed.";
    await sql()`UPDATE commands SET status = 'failed', error = ${message} WHERE id = ${id}`;
    await audit("planner", "plan_failed", id, { error: message });
  }

  const [saved] = await sql()`
    SELECT id, text, source, status, plan, error, created_at, decided_at FROM commands WHERE id = ${id}`;
  return NextResponse.json({ command: saved });
});
