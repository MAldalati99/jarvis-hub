import { NextResponse } from "next/server";
import { SESSION_COOKIE, SESSION_MAX_AGE, codeMatches, sessionToken } from "@/lib/auth";

export async function POST(request: Request) {
  if (!process.env.JARVIS_ACCESS_CODE) {
    return NextResponse.json(
      { error: "JARVIS_ACCESS_CODE is not set in Vercel yet." },
      { status: 500 },
    );
  }

  const body = (await request.json().catch(() => ({}))) as { code?: unknown };
  const attempt = typeof body.code === "string" ? body.code : "";

  if (!(await codeMatches(attempt))) {
    // Slow down guessing.
    await new Promise((r) => setTimeout(r, 1500));
    return NextResponse.json({ error: "Wrong code." }, { status: 401 });
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, (await sessionToken())!, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
  return res;
}
