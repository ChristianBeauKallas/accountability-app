"use client";

import { useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { RunnerMark } from "@/components/wellness/Runner";
import { Field, Input } from "@/components/ui/Field";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    const supabase = createClient();
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
    });
    setBusy(false);
    if (error) {
      setErr(error.message);
      return;
    }
    setSent(true);
  }

  return (
    <main className="flex min-h-dvh flex-col px-6 pb-safe-cta pt-safe">
      <div className="flex">
        <Link
          href="/login"
          aria-label="Back to log in"
          className="grid h-[30px] w-[30px] place-items-center rounded-[9px] border border-border bg-surface text-ink"
        >
          ‹
        </Link>
      </div>

      <div className="mt-4 flex flex-col items-center gap-3 text-center">
        <RunnerMark tile={60} icon={30} radius={18} />
        <h1 className="font-display text-2xl font-bold text-ink">{sent ? "Check your email" : "Forgot your password?"}</h1>
        {sent ? (
          <p role="status" className="max-w-[20rem] text-sm leading-relaxed text-body-2">
            If there&apos;s an account for <b className="break-words text-ink">{email.trim()}</b>, we&apos;ve sent a link to
            reset your password. Open it on this device, in this browser.
          </p>
        ) : (
          <p className="text-sm text-body-2">Enter your email and we&apos;ll send you a reset link.</p>
        )}
      </div>

      {sent ? (
        <button
          type="button"
          onClick={() => setSent(false)}
          className="mt-8 flex h-[52px] items-center justify-center rounded-cta border border-border bg-surface font-display font-semibold text-ink transition-colors hover:border-accent"
        >
          Try again
        </button>
      ) : (
        <form onSubmit={submit} className="mt-8 flex flex-col gap-4">
          <Field label="Email" htmlFor="email">
            <Input
              id="email"
              name="email"
              type="email"
              required
              placeholder="you@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
            />
          </Field>
          {err && <p role="alert" className="text-sm text-danger">{err}</p>}
          <button
            type="submit"
            disabled={busy || !email.trim()}
            className="flex h-[52px] items-center justify-center rounded-cta bg-accent font-display font-semibold text-surface transition-colors hover:bg-accent-dark disabled:opacity-50"
          >
            {busy ? "Sending…" : "Send reset link"}
          </button>
        </form>
      )}

      <p className="mt-6 text-center text-sm text-muted">
        <Link href="/login" className="font-semibold text-accent">
          Back to log in
        </Link>
      </p>
    </main>
  );
}
