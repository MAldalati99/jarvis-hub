import { NextResponse } from "next/server";
import { withErrors } from "@/lib/http";
import { audit, ensureSchema, sql } from "@/lib/db";

export const POST = withErrors(async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
  await ensureSchema();
  const id = Number((await params).id);
  if (!Number.isInteger(id)) return NextResponse.json({ error: "Bad command id." }, { status: 400 });

  const body = (await request.json().catch(() => ({}))) as { decision?: unknown };
  const decision = body.decision === "approved" || body.decision === "rejected" ? body.decision : null;
  if (!decision) return NextResponse.json({ error: "Decision must be approved or rejected." }, { status: 400 });

  // Only a plan that is still waiting can be decided, and only once.
  const updated = await sql()`
    UPDATE commands SET status = ${decision}, decided_at = now()
    WHERE id = ${id} AND status = 'awaiting_approval'
    RETURNING id`;
  if (updated.length === 0) {
    return NextResponse.json({ error: "This plan is not waiting for a decision." }, { status: 409 });
  }

  await sql()`
    INSERT INTO approvals (command_id, decision, user_agent)
    VALUES (${id}, ${decision}, ${request.headers.get("user-agent")})`;
  await audit("user", decision === "approved" ? "plan_approved" : "plan_rejected", id, {
    note: "Test version: nothing is executed.",
  });

  const [saved] = await sql()`
    SELECT id, text, source, status, plan, error, created_at, decided_at FROM commands WHERE id = ${id}`;
  return NextResponse.json({ command: saved });
});
