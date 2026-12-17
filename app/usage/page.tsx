"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type AgentRow = {
  agent: string;
  today_input: number;
  today_output: number;
  today_calls: number;
  week_input: number;
  week_output: number;
  week_calls: number;
  week_fast: number;
  week_strong: number;
};

type Recent = {
  at: string;
  agent: string;
  job: string;
  model: string;
  tier: string;
  input_tokens: number;
  output_tokens: number;
};

const n = (x: number) => x.toLocaleString();

export default function UsagePage() {
  const [agents, setAgents] = useState<AgentRow[] | null>(null);
  const [recent, setRecent] = useState<Recent[]>([]);
  const [tz, setTz] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/usage")
      .then(async (res) => {
        if (res.status === 401) return void (window.location.href = "/login");
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "Could not load usage.");
        setAgents(data.agents);
        setRecent(data.recent);
        setTz(data.timeZone);
      })
      .catch((e) => setError(e.message));
  }, []);

  const sum = (k: keyof AgentRow) => (agents ?? []).reduce((s, a) => s + (a[k] as number), 0);

  return (
    <main>
      <header className="top">
        <h1>Tokens</h1>
        <nav>
          <Link href="/">← Back</Link>
        </nav>
      </header>

      {error && <p className="error">{error}</p>}
      {!agents && !error && <p className="muted">Loading…</p>}

      {agents && (
        <>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Today</h3>
            <table>
              <thead>
                <tr><th>Agent</th><th>Input</th><th>Output</th><th>Calls</th></tr>
              </thead>
              <tbody>
                {agents.filter((a) => a.today_calls > 0).map((a) => (
                  <tr key={a.agent}>
                    <td>{a.agent}</td><td>{n(a.today_input)}</td><td>{n(a.today_output)}</td><td>{a.today_calls}</td>
                  </tr>
                ))}
                <tr style={{ fontWeight: 600 }}>
                  <td>Total</td><td>{n(sum("today_input"))}</td><td>{n(sum("today_output"))}</td><td>{sum("today_calls")}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0 }}>This week</h3>
            <table>
              <thead>
                <tr><th>Agent</th><th>Input</th><th>Output</th><th>Fast</th><th>Strong</th></tr>
              </thead>
              <tbody>
                {agents.map((a) => (
                  <tr key={a.agent}>
                    <td>{a.agent}</td><td>{n(a.week_input)}</td><td>{n(a.week_output)}</td>
                    <td>{n(a.week_fast)}</td><td>{n(a.week_strong)}</td>
                  </tr>
                ))}
                <tr style={{ fontWeight: 600 }}>
                  <td>Total</td><td>{n(sum("week_input"))}</td><td>{n(sum("week_output"))}</td>
                  <td>{n(sum("week_fast"))}</td><td>{n(sum("week_strong"))}</td>
                </tr>
              </tbody>
            </table>
            <p className="muted" style={{ marginBottom: 0 }}>
              Week starts Monday · time zone {tz}. Fast and Strong are input + output tokens per tier.
            </p>
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0 }}>Latest model calls</h3>
            {recent.length === 0 && <p className="muted">None yet.</p>}
            {recent.map((r, i) => (
              <div className="job" key={i}>
                <div className="head">
                  <span className="chip agent">{r.agent}</span>
                  <span className={`chip ${r.tier}`}>{r.tier}</span>
                  <span className="chip">{r.model}</span>
                </div>
                <div>{r.job}</div>
                <div className="muted">
                  {n(r.input_tokens)} in · {n(r.output_tokens)} out ·{" "}
                  {new Date(r.at).toLocaleString([], { dateStyle: "short", timeStyle: "short" })}
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </main>
  );
}
