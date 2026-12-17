"use client";

// Jarvis's spoken replies use the phone's built-in text-to-speech (free, no account).
// It prefers a calm British English voice; the user can pick another in the Voice menu.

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
  return voiceAvailable() && localStorage.getItem(KEY_ON) !== "off";
}

export function setVoiceOn(on: boolean) {
  localStorage.setItem(KEY_ON, on ? "on" : "off");
  if (!on) window.speechSynthesis.cancel();
}

export function getVoiceName() {
  return pickVoice()?.name ?? "";
}

export function setVoiceName(name: string) {
  localStorage.setItem(KEY_NAME, name);
}

export function speak(text: string, force = false) {
  if (!voiceAvailable() || (!force && !isVoiceOn())) return;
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

export function stopSpeaking() {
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
