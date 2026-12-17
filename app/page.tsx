"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  getVoiceName,
  isVoiceOn,
  listVoices,
  planSpeech,
  premiumStatus,
  setVoiceName,
  setVoiceOn,
  speak,
  stopSpeaking,
  voiceAvailable,
} from "./voice";

type Job = {
  agent: string;
  action: string;
  model_tier: "fast" | "strong";
  permission_tier: "acts_alone" | "asks_first" | "confirms_with_detail" | "never";
  reason: string;
};

type Command = {
  id: number;
  text: string;
  source: "voice" | "text";
  status: "planning" | "awaiting_approval" | "approved" | "rejected" | "failed";
  plan: { summary: string; question: string | null; jobs: Job[]; planner_model: string } | null;
  error: string | null;
  created_at: string;
};

const STATUS_LABEL: Record<Command["status"], string> = {
  planning: "Planning",
  awaiting_approval: "Waiting for you",
  approved: "Approved",
  rejected: "Rejected",
  failed: "Failed",
};

const TIER_LABEL: Record<Job["permission_tier"], string> = {
  acts_alone: "Acts alone",
  asks_first: "Asks first",
  confirms_with_detail: "Confirms with detail",
  never: "Never",
};

// Minimal typing for the browser's built-in speech recognition (Chrome on Android).
type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};

function getRecognition(): Recognition | null {
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  return Ctor ? new Ctor() : null;
}

export default function Home() {
  const [commands, setCommands] = useState<Command[]>([]);
  const [text, setText] = useState("");
  const [source, setSource] = useState<"voice" | "text">("text");
  const [listening, setListening] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [voiceSupported, setVoiceSupported] = useState(true);
  const recRef = useRef<Recognition | null>(null);
  const [voiceOn, setVoiceOnState] = useState(false);
  const [voices, setVoices] = useState<string[]>([]);
  const [voiceName, setVoiceNameState] = useState("");
  const [canSpeak, setCanSpeak] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState("");
  const finalRef = useRef("");

  const load = useCallback(async () => {
    const res = await fetch("/api/commands");
    if (res.status === 401) return (window.location.href = "/login");
    const data = await res.json().catch(() => ({}));
    if (res.ok) setCommands(data.commands);
    else setError(data.error ?? "Could not load commands.");
  }, []);

  useEffect(() => {
    load();
    setVoiceSupported(!!getRecognition());
    setCanSpeak(true);
    setVoiceOnState(isVoiceOn());
    if (voiceAvailable()) {
      const refresh = () => {
        setVoices(listVoices().map((v) => v.name));
        setVoiceNameState(getVoiceName());
      };
      refresh();
      window.speechSynthesis.addEventListener("voiceschanged", refresh);
      return () => window.speechSynthesis.removeEventListener("voiceschanged", refresh);
    }
  }, [load]);

  const heardRef = useRef("");
  const silenceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const maxTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function clearTimers() {
    if (silenceTimer.current) clearTimeout(silenceTimer.current);
    if (maxTimer.current) clearTimeout(maxTimer.current);
    silenceTimer.current = maxTimer.current = null;
  }

  // Tap once and speak. Listening ends by itself when you pause,
  // then the command is sent automatically.
  function startTalking() {
    if (listening || busy) return;
    const rec = getRecognition();
    if (!rec) return setVoiceSupported(false);
    stopSpeaking();
    finalRef.current = "";
    heardRef.current = "";
    setText("");
    rec.lang = "en-US";
    rec.continuous = false; // the phone ends the session when you stop talking
    rec.interimResults = true;
    rec.onresult = (e) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) finalRef.current += r[0].transcript + " ";
        else interim += r[0].transcript;
      }
      heardRef.current = (finalRef.current + interim).trim();
      setText(heardRef.current);
      // Backup end-of-speech: 2 seconds with no new words.
      if (silenceTimer.current) clearTimeout(silenceTimer.current);
      silenceTimer.current = setTimeout(() => rec.stop(), 2000);
    };
    rec.onerror = (e) => {
      if (e.error === "not-allowed") setError("Allow microphone access for this site to use voice.");
      else if (e.error === "no-speech") setError("I didn't hear anything. Tap and try again.");
      else if (e.error !== "aborted") setError(`Voice error: ${e.error}`);
    };
    rec.onend = () => {
      clearTimers();
      setListening(false);
      const heard = heardRef.current.trim();
      if (heard) submit({ text: heard, source: "voice" });
    };
    recRef.current = rec;
    setError("");
    setSource("voice");
    setListening(true);
    // Safety net: never listen longer than 20 seconds.
    maxTimer.current = setTimeout(() => rec.stop(), 20000);
    rec.start();
  }

  function stopTalking() {
    recRef.current?.stop();
  }

  async function submit(spoken?: { text: string; source: "voice" }) {
    const t = (spoken?.text ?? text).trim();
    const src = spoken?.source ?? source;
    if (!t) return;
    setBusy(true);
    setError("");
    const res = await fetch("/api/commands", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: t, source: src }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      setText("");
      setSource("text");
      setCommands((cs) => [data.command, ...cs.filter((c) => c.id !== data.command.id)]);
      if (data.command.plan) speak(planSpeech(data.command.plan));
      else if (data.command.error) speak("My apologies. I couldn't prepare a plan for that.");
    } else {
      setError(data.error ?? "Something went wrong.");
    }
    setBusy(false);
  }

  async function decide(id: number, decision: "approved" | "rejected") {
    const res = await fetch(`/api/commands/${id}/decision`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ decision }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      setCommands((cs) => cs.map((c) => (c.id === id ? data.command : c)));
      speak(
        decision === "approved"
          ? "Approved. As this is the test version, nothing will be carried out."
          : "Understood. I've set that plan aside.",
      );
    }
    else setError(data.error ?? "Could not save your decision.");
  }

  async function logout() {
    await fetch("/api/logout", { method: "POST" });
    window.location.href = "/login";
  }

  return (
    <main>
      <header className="top">
        <h1>
          Jarvis<span className="badge-test">TEST</span>
        </h1>
        <nav>
          {canSpeak && (
            <button
              className="linkbtn"
              aria-label={voiceOn ? "Mute Jarvis" : "Unmute Jarvis"}
              onClick={() => {
                setVoiceOn(!voiceOn);
                setVoiceOnState(!voiceOn);
              }}
            >
              {voiceOn ? "🔊" : "🔇"}
            </button>
          )}
          <Link href="/usage">Tokens</Link>
          <button className="linkbtn" onClick={logout}>Lock</button>
        </nav>
      </header>

      {voiceSupported ? (
        <button
          className={`talk ${listening ? "on" : ""}`}
          onClick={() => (listening ? stopTalking() : startTalking())}
          disabled={busy}
        >
          {busy ? "Thinking…" : listening ? "Listening… (tap to finish)" : "🎙 Tap to talk"}
        </button>
      ) : (
        <p className="muted">Voice is not available in this browser. Use Chrome on Android, or type below.</p>
      )}

      <div className="card">
        <textarea
          rows={3}
          placeholder="Or type a command, e.g. “Check today’s tender emails and draft replies”"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setSource("text");
          }}
        />
        <div style={{ height: 10 }} />
        <div className="row">
          <button className="primary" onClick={() => submit()} disabled={busy || listening || !text.trim()} style={{ flex: 1 }}>
            {busy ? "Planning…" : "Make a plan"}
          </button>
        </div>
        {error && <p className="error">{error}</p>}
        <p className="muted" style={{ marginBottom: 0 }}>
          Test version: approving a plan only records your decision. Nothing is executed.
        </p>
      </div>

      {canSpeak && (
        <details className="card">
          <summary>Jarvis&apos;s voice</summary>
          <div style={{ height: 10 }} />
          <button
            className="primary"
            style={{ width: "100%" }}
            onClick={async () => {
              setVoiceStatus("Preparing…");
              await speak("Good evening. Jarvis at your service. How may I help?", true);
              const { premium, premiumError } = premiumStatus();
              setVoiceStatus(
                premium === "on"
                  ? "Using the ElevenLabs voice."
                  : premiumError
                    ? `ElevenLabs problem: ${premiumError} Using the phone voice instead.`
                    : "Using the phone's built-in voice. Add ELEVENLABS_API_KEY in Vercel for a natural voice.",
              );
            }}
          >
            ▶ Test voice
          </button>
          {voiceStatus && <p className="muted">{voiceStatus}</p>}
          {voices.length > 0 && (
            <>
              <p className="muted" style={{ marginBottom: 6 }}>Backup phone voice (used when ElevenLabs is not available):</p>
              <select
            value={voiceName}
            onChange={(e) => {
              setVoiceName(e.target.value);
              setVoiceNameState(e.target.value);
            }}
          >
            {voices.map((v) => (
              <option key={v} value={v}>{v}</option>
            ))}
          </select>
            </>
          )}
        </details>
      )}

      {commands.length === 0 && <p className="muted">No commands yet.</p>}

      {commands.map((c) => (
        <div className="card" key={c.id}>
          <div className="row" style={{ justifyContent: "space-between" }}>
            <span className="muted">
              #{c.id} · {c.source === "voice" ? "🎙 voice" : "⌨ text"} ·{" "}
              {new Date(c.created_at).toLocaleString([], { dateStyle: "short", timeStyle: "short" })}
            </span>
            <span className={`status ${c.status}`}>{STATUS_LABEL[c.status]}</span>
          </div>
          <p style={{ margin: "8px 0" }}>“{c.text}”</p>

          {c.error && <p className="error">{c.error}</p>}

          {c.plan && (
            <>
              <p style={{ margin: "8px 0", fontWeight: 600 }}>{c.plan.summary}</p>
              {c.plan.question && (
                <p style={{ color: "var(--warn)", margin: "8px 0" }}>❓ {c.plan.question}</p>
              )}
              {c.plan.jobs.map((j, i) => (
                <div className="job" key={i}>
                  <div className="head">
                    <span className="chip agent">{j.agent}</span>
                    <span className={`chip ${j.model_tier}`}>{j.model_tier}</span>
                    <span className={`chip ${j.permission_tier}`}>{TIER_LABEL[j.permission_tier]}</span>
                  </div>
                  <div>{j.action}</div>
                  <div className="muted">{j.reason}</div>
                </div>
              ))}
            </>
          )}

          {c.status === "awaiting_approval" && (
            <div className="row" style={{ marginTop: 12 }}>
              <button className="bad" onClick={() => decide(c.id, "rejected")}>Reject</button>
              <button className="ok" onClick={() => decide(c.id, "approved")}>Approve</button>
            </div>
          )}
        </div>
      ))}
    </main>
  );
}
