"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { MIN_PASSWORD_LENGTH, PASSWORD_HINT, newPasswordError } from "@/lib/password";
import { Field } from "@/components/ui/Field";
import { PasswordInput } from "@/components/ui/PasswordInput";

export function ChangePassword() {
  const [open, setOpen] = useState(false);
  const [pw, setPw] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  function toggle(next: boolean) {
    setOpen(next);
    setPw("");
    setConfirm("");
    setErr(null);
    setSaved(false);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const invalid = newPasswordError(pw, confirm);
    setErr(invalid);
    if (invalid) return;
    setBusy(true);
    const supabase = createClient();
    const { error } = await supabase.auth.updateUser({ password: pw });
    setBusy(false);
    if (error) {
      setErr(error.message);
      return;
    }
    toggle(false);
    setSaved(true);
  }

  if (!open) {
    return (
      <div>
        <button
          type="button"
          onClick={() => toggle(true)}
          className="w-full rounded-btn border border-border bg-surface py-2.5 text-sm font-semibold text-ink"
        >
          Change password
        </button>
        {saved && <p role="status" className="mt-2 text-center text-sm font-semibold text-accent">Password updated.</p>}
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3.5 rounded-card border border-border bg-surface p-4 shadow-card">
      <h2 className="font-display text-base font-bold text-ink">Change password</h2>
      <Field label="New password" htmlFor="change-password" hint={PASSWORD_HINT}>
        <PasswordInput
          id="change-password"
          name="new-password"
          required
          minLength={MIN_PASSWORD_LENGTH}
          value={pw}
          onChange={(e) => setPw(e.target.value)}
          autoComplete="new-password"
        />
      </Field>
      <Field label="Confirm new password" htmlFor="change-password-confirm">
        <PasswordInput
          id="change-password-confirm"
          name="confirm-password"
          required
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          autoComplete="new-password"
        />
      </Field>
      {err && <p role="alert" className="text-sm text-danger">{err}</p>}
      <div className="flex gap-2.5">
        <button
          type="button"
          onClick={() => toggle(false)}
          className="h-11 flex-1 rounded-btn border border-border bg-surface text-sm font-semibold text-ink"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={busy || !pw || !confirm}
          className="h-11 flex-1 rounded-btn bg-accent font-display text-sm font-semibold text-surface disabled:opacity-50"
        >
          {busy ? "Saving…" : "Update password"}
        </button>
      </div>
    </form>
  );
}
