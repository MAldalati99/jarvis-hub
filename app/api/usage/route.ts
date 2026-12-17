import { NextResponse } from "next/server";
import { withErrors } from "@/lib/http";
import { ensureSchema, sql, timeZone } from "@/lib/db";

export const GET = withErrors(async () => {
  await ensureSchema();
  const tz = timeZone();
  // "Today" and "this week" (starting Monday) in your local time zone.
  const rows = await sql()`
    WITH bounds AS (
      SELECT
        (date_trunc('day',  now() AT TIME ZONE ${tz}) AT TIME ZONE ${tz}) AS day_start,
        (date_trunc('week', now() AT TIME ZONE ${tz}) AT TIME ZONE ${tz}) AS week_start
    )
    SELECT
      t.agent,
      COALESCE(SUM(t.input_tokens)  FILTER (WHERE t.at >= b.day_start), 0)::int  AS today_input,
      COALESCE(SUM(t.output_tokens) FILTER (WHERE t.at >= b.day_start), 0)::int  AS today_output,
      COUNT(*) FILTER (WHERE t.at >= b.day_start)::int                           AS today_calls,
      COALESCE(SUM(t.input_tokens), 0)::int                                      AS week_input,
      COALESCE(SUM(t.output_tokens), 0)::int                                     AS week_output,
      COUNT(*)::int                                                              AS week_calls,
      COALESCE(SUM(t.input_tokens + t.output_tokens) FILTER (WHERE t.tier = 'fast'), 0)::int   AS week_fast,
      COALESCE(SUM(t.input_tokens + t.output_tokens) FILTER (WHERE t.tier = 'strong'), 0)::int AS week_strong
    FROM token_log t, bounds b
    WHERE t.at >= b.week_start
    GROUP BY t.agent
    ORDER BY (SUM(t.input_tokens + t.output_tokens)) DESC`;

  const recent = await sql()`
    SELECT at, agent, job, model, tier, input_tokens, output_tokens
    FROM token_log ORDER BY at DESC LIMIT 15`;

  return NextResponse.json({ timeZone: tz, agents: rows, recent });
});
