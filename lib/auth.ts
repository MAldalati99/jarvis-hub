// Session cookie = HMAC of a fixed label, keyed by the access code.
// Changing JARVIS_ACCESS_CODE in Vercel signs every device out.
// Uses Web Crypto only, so it runs in both the proxy and the API routes.

export const SESSION_COOKIE = "jarvis_session";
export const SESSION_MAX_AGE = 60 * 60 * 24 * 30; // 30 days

function bytesToHex(buf: ArrayBuffer) {
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function sessionToken(): Promise<string | null> {
  const code = process.env.JARVIS_ACCESS_CODE;
  if (!code) return null;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(code),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode("jarvis-session-v1"));
  return bytesToHex(sig);
}

export function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function isValidSession(cookieValue: string | undefined) {
  const expected = await sessionToken();
  return !!expected && !!cookieValue && safeEqual(cookieValue, expected);
}

async function sha256Hex(s: string) {
  return bytesToHex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
}

export async function codeMatches(attempt: string) {
  const code = process.env.JARVIS_ACCESS_CODE;
  if (!code) return false;
  // Compare hashes so the comparison time does not depend on the code's length.
  return safeEqual(await sha256Hex(attempt), await sha256Hex(code));
}
