import { NextResponse } from "next/server";
import { withErrors } from "@/lib/http";

// Turns Jarvis's reply into natural speech with ElevenLabs.
// Needs ELEVENLABS_API_KEY in Vercel. Without it, the phone's built-in voice is used instead.

// "George": a warm, calm British voice from ElevenLabs' default set.
const DEFAULT_VOICE_ID = "JBFqnCBsd6RMkjVDRZzb";

export const POST = withErrors(async (request: Request) => {
  const key = process.env.ELEVENLABS_API_KEY;
  if (!key) return NextResponse.json({ error: "no_key" }, { status: 404 });

  const body = (await request.json().catch(() => ({}))) as { text?: unknown };
  const text = typeof body.text === "string" ? body.text.trim().slice(0, 600) : "";
  if (!text) return NextResponse.json({ error: "Nothing to say." }, { status: 400 });

  const voiceId = process.env.ELEVENLABS_VOICE_ID || DEFAULT_VOICE_ID;
  const res = await fetch(
    `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`,
    {
      method: "POST",
      headers: { "xi-api-key": key, "Content-Type": "application/json", Accept: "audio/mpeg" },
      body: JSON.stringify({
        text,
        model_id: "eleven_flash_v2_5", // fast, and uses fewer of the monthly free credits
        voice_settings: { stability: 0.5, similarity_boost: 0.75 },
      }),
    },
  );

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    console.error("ElevenLabs error", res.status, detail.slice(0, 300));
    const message =
      res.status === 401
        ? "ElevenLabs rejected the key. Check ELEVENLABS_API_KEY in Vercel."
        : res.status === 429 || detail.includes("quota")
          ? "ElevenLabs monthly credits are used up."
          : `ElevenLabs error ${res.status}.`;
    return NextResponse.json({ error: message }, { status: 502 });
  }

  return new Response(res.body, {
    headers: { "Content-Type": "audio/mpeg", "Cache-Control": "no-store" },
  });
});
