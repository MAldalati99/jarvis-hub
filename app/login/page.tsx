"use client";

import { useState } from "react";

export default function LoginPage() {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const res = await fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code }),
    });
    if (res.ok) {
      window.location.href = "/";
    } else {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? "Could not unlock.");
      setBusy(false);
    }
  }

  return (
    <main>
      <header className="top">
        <h1>Jarvis</h1>
      </header>
      <form className="card" onSubmit={submit}>
        <p style={{ marginTop: 0 }}>Enter your access code.</p>
        <input
          type="password"
          autoComplete="current-password"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          autoFocus
        />
        <div style={{ height: 12 }} />
        <button className="primary" disabled={busy || !code} style={{ width: "100%" }}>
          {busy ? "Checking…" : "Unlock"}
        </button>
        {error && <p className="error">{error}</p>}
      </form>
    </main>
  );
}
