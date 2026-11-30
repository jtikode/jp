"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

export function SeriesSignIn() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/series/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Sign in failed.");
        return;
      }
      router.push("/series");
      router.refresh();
    } catch {
      setError("Network problem. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <div>
        <label htmlFor="series-user" className="mb-1 block text-sm font-medium text-slate-700">
          Username
        </label>
        <input
          id="series-user"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          autoComplete="username"
          autoCapitalize="none"
          required
          className="h-12 w-full rounded-xl border-2 border-slate-300 px-3 text-base text-slate-900 focus:border-blue-600 focus:outline-none"
        />
      </div>
      <div>
        <label htmlFor="series-pass" className="mb-1 block text-sm font-medium text-slate-700">
          Password
        </label>
        <input
          id="series-pass"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="current-password"
          required
          className="h-12 w-full rounded-xl border-2 border-slate-300 px-3 text-base text-slate-900 focus:border-blue-600 focus:outline-none"
        />
      </div>
      {error && <p className="text-sm font-medium text-red-600">{error}</p>}
      <button type="submit" disabled={busy} className="min-h-12 rounded-xl bg-blue-700 text-base font-semibold text-white disabled:opacity-50">
        {busy ? "Signing in..." : "Sign in"}
      </button>
    </form>
  );
}
