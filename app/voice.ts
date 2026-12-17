"use client";

// Jarvis speaks with ElevenLabs when ELEVENLABS_API_KEY is set in Vercel,
// otherwise with the phone's built-in text-to-speech (a calm British English voice if available).

const PREFERRED = [
  "Google UK English Male",
  "Microsoft Ryan",
  "Microsoft George",
  "Daniel",
  "Arthur",
  "Oliver",
];

const KEY_ON = "jarvis_voice_on";
const KEY_NAME = "jarvis_voice_name";

export function voiceAvailable() {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

export function listVoices(): SpeechSynthesisVoice[] {
  if (!voiceAvailable()) return [];
  return window.speechSynthesis
    .getVoices()
    .filter((v) => v.lang.toLowerCase().startsWith("en"))
    .sort((a, b) => Number(b.lang === "en-GB") - Number(a.lang === "en-GB") || a.name.localeCompare(b.name));
}

function pickVoice(): SpeechSynthesisVoice | null {
  const voices = listVoices();
  const saved = localStorage.getItem(KEY_NAME);
  if (saved) {
    const v = voices.find((x) => x.name === saved);
    if (v) return v;
  }
  for (const name of PREFERRED) {
    const v = voices.find((x) => x.name.includes(name));
    if (v) return v;
  }
  return voices.find((v) => v.lang === "en-GB") ?? voices[0] ?? null;
}

export function isVoiceOn() {
  return localStorage.getItem(KEY_ON) !== "off";
}

export function setVoiceOn(on: boolean) {
  localStorage.setItem(KEY_ON, on ? "on" : "off");
  if (!on) stopSpeaking();
}

export function getVoiceName() {
  return pickVoice()?.name ?? "";
}

export function setVoiceName(name: string) {
  localStorage.setItem(KEY_NAME, name);
}

// Premium voice (ElevenLabs via /api/speak). "unknown" until the first try.
let premium: "unknown" | "on" | "off" = "unknown";
let premiumError = "";
let current: HTMLAudioElement | null = null;

export function premiumStatus() {
  return { premium, premiumError };
}

function speakBuiltIn(text: string) {
  const synth = window.speechSynthesis;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  const v = pickVoice();
  if (v) {
    u.voice = v;
    u.lang = v.lang;
  } else {
    u.lang = "en-GB";
  }
  u.rate = 0.95; // unhurried
  u.pitch = 0.9; // slightly lower
  synth.speak(u);
}

async function speakPremium(text: string): Promise<boolean> {
  if (premium === "off") return false;
  try {
    const res = await fetch("/api/speak", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      if (data.error === "no_key") premium = "off";
      else premiumError = data.error ?? "Premium voice failed.";
      return false;
    }
    premium = "on";
    premiumError = "";
    const url = URL.createObjectURL(await res.blob());
    const audio = new Audio(url);
    audio.onended = () => URL.revokeObjectURL(url);
    current = audio;
    await audio.play();
    return true;
  } catch {
    return false;
  }
}

export async function speak(text: string, force = false) {
  if (typeof window === "undefined" || (!force && !isVoiceOn())) return;
  stopSpeaking();
  if (await speakPremium(text)) return;
  if (voiceAvailable()) speakBuiltIn(text);
}

export function stopSpeaking() {
  if (current) {
    current.pause();
    current = null;
  }
  if (voiceAvailable()) window.speechSynthesis.cancel();
}

// What Jarvis says when a plan arrives.
export function planSpeech(plan: { summary: string; question: string | null; jobs: unknown[] }) {
  const n = plan.jobs.length;
  const jobs = n === 1 ? "one job" : `${n} jobs`;
  const parts = [`Very well. ${plan.summary}`, `I've prepared ${jobs} for your review.`];
  if (plan.question) parts.push(`One question first: ${plan.question}`);
  else parts.push("Shall I proceed?");
  return parts.join(" ");
}
