"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { MIN_PASSWORD_LENGTH, PASSWORD_HINT, newPasswordError } from "@/lib/password";
import { RunnerMark } from "@/components/wellness/Runner";
import { Field } from "@/components/ui/Field";
import { PasswordInput } from "@/components/ui/PasswordInput";

// Reached from the reset email via /auth/callback, which signs the user in.
export default function ResetPasswordPage() {
  const router = useRouter();
  const [session, setSession] = useState<"checking" | "ready" | "missing">("checking");
  const [pw, setPw] = useState("");
  const [confirm, setConfirm] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    createClient()
      .auth.getUser()
      .then(({ data }) => setSession(data.user ? "ready" : "missing"))
      .catch(() => setSession("missing"));
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const invalid = newPasswordError(pw, confirm);
    setErr(invalid);
    if (invalid) return;
    setBusy(true);
    const supabase = createClient();
    const { error } = await supabase.auth.updateUser({ password: pw });
    if (error) {
      setErr(error.message);
      setBusy(false);
      return;
    }
    router.push("/feed");
    router.refresh();
  }

  return (
    <main className="flex min-h-dvh flex-col px-6 pb-safe-cta pt-safe">
      <div className="flex flex-col items-center gap-3 text-center">
        <RunnerMark tile={60} icon={30} radius={18} />
        <h1 className="font-display text-2xl font-bold text-ink">
          {session === "missing" ? "This link has expired" : "Set a new password"}
        </h1>
        <p className="max-w-[20rem] text-sm leading-relaxed text-body-2">
          {session === "missing"
            ? "Reset links work once, in the browser you requested them from. Request a new one to continue."
            : "Choose a new password for your account."}
        </p>
      </div>

      {session === "missing" ? (
        <Link
          href="/forgot-password"
          className="mt-8 flex h-[52px] items-center justify-center rounded-cta bg-accent font-display font-semibold text-surface transition-colors hover:bg-accent-dark"
        >
          Request a new link
        </Link>
      ) : (
        <form onSubmit={submit} className="mt-8 flex flex-col gap-4">
          <Field label="New password" htmlFor="new-password" hint={PASSWORD_HINT}>
            <PasswordInput
              id="new-password"
              name="new-password"
              required
              minLength={MIN_PASSWORD_LENGTH}
              value={pw}
              onChange={(e) => setPw(e.target.value)}
              autoComplete="new-password"
            />
          </Field>
          <Field label="Confirm new password" htmlFor="confirm-password">
            <PasswordInput
              id="confirm-password"
              name="confirm-password"
              required
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              autoComplete="new-password"
            />
          </Field>
          {err && <p role="alert" className="text-sm text-danger">{err}</p>}
          <button
            type="submit"
            disabled={busy || session !== "ready" || !pw || !confirm}
            className="flex h-[52px] items-center justify-center rounded-cta bg-accent font-display font-semibold text-surface transition-colors hover:bg-accent-dark disabled:opacity-50"
          >
            {busy ? "Saving…" : "Save new password"}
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
