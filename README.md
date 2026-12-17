# Jarvis: phase 1 (test version)

A phone web app: speak or type a command, Jarvis plans it as jobs, and you approve or reject the plan. **Nothing is executed in this version**; approvals are only recorded.

## What's inside

| Part | Where |
|---|---|
| Main screen: push-to-talk, text box, plans, Approve/Reject | `app/page.tsx` |
| Token screen: per agent, today and this week | `app/usage/page.tsx` |
| Access-code lock | `proxy.ts`, `lib/auth.ts`, `app/login/page.tsx` |
| Planner (Claude) | `lib/planner.ts` |
| Database tables (created automatically on first use) | `lib/db.ts` |

Tables: `commands`, `approvals`, `audit_log`, `token_log`.

Model tiers: fast = `claude-haiku-5-5`, strong = `claude-opus-5-5`. The planner itself runs on the strong tier.

## Environment variables (set in Vercel)

| Name | Who sets it |
|---|---|
| `ANTHROPIC_API_KEY` | You |
| `JARVIS_ACCESS_CODE` | You: the code you type to unlock the app |
| `DATABASE_URL` | Vercel, when you connect Neon under Storage |
| `ELEVENLABS_API_KEY` | Optional, you: natural voice. Without it the phone's built-in voice is used |
| `ELEVENLABS_VOICE_ID` | Optional: another ElevenLabs voice (default "George") |
| `JARVIS_TIMEZONE` | Optional, defaults to `Asia/Dubai` |

Changing `JARVIS_ACCESS_CODE` signs out every device.

## Install on Android

Open the app's address in Chrome → menu ⋮ → **Add to Home screen** (or **Install app**).
