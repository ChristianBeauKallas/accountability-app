"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { makeInviteCode } from "@/lib/wellness";
import { BobLoader } from "@/components/wellness/BobLoader";
import { Field, Input } from "@/components/ui/Field";
import { NumberInput } from "@/components/ui/NumberInput";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { ensureAccount, uploadAvatar } from "@/lib/onboarding";
import { MIN_PASSWORD_LENGTH, PASSWORD_HINT } from "@/lib/password";

type Step = "days" | "mins" | "hours" | "bonus" | "review" | "business" | "account";
const ORDER: Step[] = ["days", "mins", "hours", "bonus", "review", "business", "account"];

type Key = "days" | "mins" | "hours" | "bonus";
const QKEYS: Key[] = ["days", "mins", "hours", "bonus"];
const BOUNDS: Record<Key, [number, number, number]> = {
  days: [1, 31, 1],
  mins: [5, 120, 5],
  hours: [1, 40, 1],
  bonus: [0, 500, 5],
};

const QMETA: Record<Key, { title: string; unit: string; prefix?: string; help: string }> = {
  days: {
    title: "How many days a month\nshould they exercise?",
    unit: "days / month",
    help: "The number of days someone exercises to qualify that month.",
  },
  mins: {
    title: "How long should\neach workout be?",
    unit: "minutes / day",
    help: "The least a workout can be to count. Shorter sessions can add up across the day.",
  },
  hours: {
    title: "How many wellness hours\ndo they earn per month?",
    unit: "hours / month",
    help: "Paid time they bank each qualifying month — usable later as sick days.",
  },
  bonus: {
    title: "What's the\nmonthly cash bonus?",
    unit: "per qualifying month",
    prefix: "$",
    help: "Added to their paycheck each month they hit the goal. Set it to $0 to skip.",
  },
};

export default function SetupPage() {
  const router = useRouter();
  const [step, setStep] = useState<Step>("days");
  const [draft, setDraft] = useState({ days: 12, mins: 30, hours: 4, bonus: 50 });
  const [business, setBusiness] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoURL, setPhotoURL] = useState<string | null>(null);
  const [loader, setLoader] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const idx = ORDER.indexOf(step);
  const progress = Math.round(((idx + 1) / ORDER.length) * 100);
  const bump = (k: Key, dir: 1 | -1) => {
    const [min, max, s] = BOUNDS[k];
    setDraft((d) => ({ ...d, [k]: Math.min(max, Math.max(min, d[k] + dir * s)) }));
  };
  const setValue = (k: Key, n: number) => setDraft((d) => ({ ...d, [k]: n }));
  const go = (next: Step, message: string, ms = 650) => {
    setLoader(message);
    window.setTimeout(() => {
      setLoader(null);
      setStep(next);
    }, ms);
  };
  const back = () => (idx > 0 ? setStep(ORDER[idx - 1]) : router.push("/"));

  function pickPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0] ?? null;
    setPhoto(f);
    setPhotoURL(f ? URL.createObjectURL(f) : null);
  }

  async function createProgram(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setLoader("Creating your incentive group…");
    const supabase = createClient();

    const account = await ensureAccount(supabase, email, pw);
    if (account.error !== null) {
      setLoader(null);
      setErr(account.error);
      return;
    }

    // Creates the program and makes this user its admin in one transaction.
    const { error } = await supabase.rpc("wl_create_program_and_admin", {
      p_name: business.trim(),
      p_days_goal: draft.days,
      p_mins_per_day: draft.mins,
      p_bank_hours_per_month: draft.hours,
      p_monthly_bonus_cents: draft.bonus * 100,
      p_invite_code: makeInviteCode(business),
      p_member_name: name.trim(),
      p_avatar_url: await uploadAvatar(supabase, account.userId, photo),
    });
    if (error) {
      setLoader(null);
      setErr(error.message);
      return;
    }

    router.push("/feed");
    router.refresh();
  }

  const k = step as Key;
  const isQuestion = QKEYS.includes(k);

  return (
    <main
      className="relative flex h-dvh flex-col"
      style={{ background: "linear-gradient(180deg, rgb(var(--c-accent-soft)), rgb(var(--c-ground)) 40%)" }}
    >
      <div className="flex shrink-0 items-center gap-3 px-5 pb-1 pt-safe">
        <button type="button" onClick={back} aria-label="Back" className="grid h-[30px] w-[30px] place-items-center rounded-[9px] border border-border bg-surface text-ink">
          ‹
        </button>
        <div
          role="progressbar"
          aria-label="Setup progress"
          aria-valuemin={1}
          aria-valuemax={ORDER.length}
          aria-valuenow={idx + 1}
          className="h-1 flex-1 overflow-hidden rounded-pill bg-track"
        >
          <div className="h-full rounded-pill bg-accent transition-[width] duration-300" style={{ width: `${progress}%` }} />
        </div>
        <Link href="/" aria-label="Close" className="grid h-[30px] w-[30px] place-items-center rounded-[9px] border border-border bg-surface text-ink">
          ×
        </Link>
      </div>

      <div key={step} className="flex-1 overflow-y-auto overflow-x-hidden">
        <div className="animate-tour-screen flex min-h-full flex-col px-[26px] pb-safe-cta pt-5">
          {isQuestion && (
            <Question
              k={k}
              value={draft[k]}
              draft={draft}
              bump={bump}
              setValue={setValue}
              lead={
                k === "days"
                  ? {
                      title: "Let's build your team's wellness incentive.",
                      sub: "Four quick questions. You can change anything later.",
                    }
                  : undefined
              }
              prompt={k === "days" ? "First — how many days a month should they exercise?" : undefined}
              onNext={() => {
                if (k === "bonus") go("review", "Putting your team's incentive together…", 1500);
                else go(ORDER[idx + 1], "Got it.", 600);
              }}
            />
          )}

          {step === "review" && (
            <>
              <Eyebrow>Your incentive program</Eyebrow>
              <h2 className="mt-1.5 font-display text-[2rem] font-bold leading-[1.06] tracking-tight text-ink">Here&apos;s the deal.</h2>

              <div className="mt-5 rounded-card border border-border bg-gradient-to-br from-accent-soft to-surface p-4 shadow-card">
                <div className="mb-1.5 font-display text-[0.64rem] font-semibold uppercase tracking-[0.1em] text-accent">What your team earns</div>
                <p className="font-display text-[1.2rem] font-semibold leading-snug text-ink">
                  <b>{draft.hours} wellness {draft.hours === 1 ? "hour" : "hours"}</b> + <b>${draft.bonus}</b> for every month with{" "}
                  <b>{draft.days} {draft.days === 1 ? "day" : "days"}</b> of <b>{draft.mins}+ minute</b> workouts.
                </p>
              </div>

              <div className="mt-4 rounded-card border border-border bg-surface px-4 shadow-card">
                {[
                  ["Days a month to qualify", `${draft.days} ${draft.days === 1 ? "day" : "days"}`],
                  ["Minutes per day", `${draft.mins} min`],
                  ["Wellness hours banked", `${draft.hours} / month`],
                  ["Monthly cash bonus", `$${draft.bonus}`],
                ].map(([l, r], i, a) => (
                  <div key={l} className={`flex items-center justify-between gap-3 py-[13px] ${i < a.length - 1 ? "border-b border-border" : ""}`}>
                    <span className="text-[0.84rem] text-body-2">{l}</span>
                    <span className="font-display text-[0.98rem] font-bold text-ink">{r}</span>
                  </div>
                ))}
              </div>

              <p className="mt-3 text-center text-[0.8rem] text-muted">You can fine-tune all of this later.</p>
              <div className="min-h-[18px] flex-1" />
              <Cta label="Create incentive program" onClick={() => go("business", "Locking it in…", 1100)} />
            </>
          )}

          {step === "business" && (
            <>
              <Eyebrow>Almost there</Eyebrow>
              <h2 className="mt-1.5 font-display text-[2rem] font-bold leading-[1.06] tracking-tight text-ink">Name your group.</h2>
              <p className="mt-3 text-[0.95rem] leading-relaxed text-body-2">Your business or office name — it&apos;s what your team sees at the top of the app.</p>
              <div className="mt-5">
                <Input aria-label="Group name" placeholder="e.g. Noel Pierce Agency" value={business} onChange={(e) => setBusiness(e.target.value)} />
              </div>
              <div className="min-h-[18px] flex-1" />
              <Cta label="Continue" disabled={!business.trim()} onClick={() => go("account", `Setting up ${business.trim() || "your team"}…`, 1000)} />
            </>
          )}

          {step === "account" && (
            <form onSubmit={createProgram} className="flex flex-1 flex-col">
              <Eyebrow>Last step</Eyebrow>
              <h2 className="mt-1.5 font-display text-[2rem] font-bold leading-[1.06] tracking-tight text-ink">Create your profile.</h2>
              <p className="mt-3 text-[0.95rem] leading-relaxed text-body-2">You&apos;ll be the first member and an admin of {business.trim() || "your team"}.</p>
              <div className="mt-4 flex justify-center">
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="relative grid h-[104px] w-[104px] place-items-center overflow-hidden rounded-full border border-dashed border-border bg-chip text-muted"
                >
                  {photoURL ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={photoURL} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <span className="text-[0.68rem]">Add photo</span>
                  )}
                </button>
                <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={pickPhoto} />
              </div>
              <div className="mt-4 flex flex-col gap-3">
                <Field label="Your name" htmlFor="name">
                  <Input id="name" name="name" required value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
                </Field>
                <Field label="Email" htmlFor="email">
                  <Input id="email" name="email" type="email" required placeholder="you@company.com" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
                </Field>
                <Field label="Password" htmlFor="password" hint={PASSWORD_HINT}>
                  <PasswordInput id="password" name="password" required minLength={MIN_PASSWORD_LENGTH} value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" />
                </Field>
              </div>
              {err && <p className="mt-3 text-sm text-danger">{err}</p>}
              <div className="min-h-[16px] flex-1" />
              <Cta label="Create my incentive group" disabled={loader !== null || !name.trim() || !email.trim() || pw.length < MIN_PASSWORD_LENGTH} />
            </form>
          )}
        </div>
      </div>

      {loader && <BobLoader message={loader} />}
    </main>
  );
}

function Eyebrow({ children }: { children: React.ReactNode }) {
  return <div className="font-display text-[0.72rem] font-semibold uppercase tracking-[0.12em] text-accent">{children}</div>;
}

function Question({
  k,
  value,
  draft,
  bump,
  setValue,
  onNext,
  lead,
  prompt,
}: {
  k: Key;
  value: number;
  draft: { days: number; mins: number; hours: number; bonus: number };
  bump: (k: Key, dir: 1 | -1) => void;
  setValue: (k: Key, n: number) => void;
  onNext: () => void;
  lead?: { title: string; sub: string };
  prompt?: string;
}) {
  const m = QMETA[k];
  const [min, max] = BOUNDS[k];
  return (
    <>
      {lead ? (
        <>
          <h2 className="font-display text-[1.7rem] font-bold leading-[1.12] tracking-tight text-ink">{lead.title}</h2>
          <p className="mt-2.5 text-[0.92rem] leading-snug text-body-2">{lead.sub}</p>
          <div className="mt-6 font-display text-[1.05rem] font-bold text-ink">{prompt}</div>
        </>
      ) : (
        <h2 className="whitespace-pre-line font-display text-[1.85rem] font-bold leading-[1.1] tracking-tight text-ink">{m.title}</h2>
      )}

      <div className="mt-7 flex items-center justify-center gap-[18px]">
        <button type="button" onClick={() => bump(k, -1)} disabled={value <= min} aria-label="Decrease" className="disabled:opacity-40 h-[58px] w-[58px] flex-none rounded-full border border-border bg-surface text-[1.7rem] text-ink shadow-card transition-colors hover:border-accent hover:text-accent active:scale-95">
          −
        </button>
        <div className="min-w-[120px] text-center">
          <label className="flex cursor-text items-baseline justify-center border-b-2 border-border font-display text-[3.4rem] font-bold leading-none tabular-nums text-ink transition-colors focus-within:border-accent">
            {m.prefix}
            <NumberInput
              value={value}
              min={min}
              max={max}
              onChange={(n) => setValue(k, n)}
              aria-label={m.unit}
              // Hug the digits when there's a prefix, so "$" sits right next to them.
              style={{ width: m.prefix ? `${String(value).length + 0.2}ch` : 120 }}
              className="bg-transparent text-center outline-none"
            />
          </label>
          <span className="mt-1.5 block text-[0.76rem] font-semibold text-muted">{m.unit}</span>
        </div>
        <button type="button" onClick={() => bump(k, 1)} disabled={value >= max} aria-label="Increase" className="disabled:opacity-40 h-[58px] w-[58px] flex-none rounded-full border border-border bg-surface text-[1.7rem] text-ink shadow-card transition-colors hover:border-accent hover:text-accent active:scale-95">
          +
        </button>
      </div>

      <p className="mx-auto mt-5 max-w-[19rem] text-center text-[0.86rem] leading-snug text-body-2">{m.help}</p>

      <div className="min-h-[18px] flex-1" />

      <DealPreview draft={draft} step={k} />
      <Cta label="Continue" onClick={onNext} />
    </>
  );
}

// Progressive "deal so far" — only reveals the parts the admin has reached.
function DealPreview({ draft, step }: { draft: { days: number; mins: number; hours: number; bonus: number }; step: Key }) {
  const i = QKEYS.indexOf(step);
  const showMins = i >= 1;
  const showHours = i >= 2;
  const showBonus = i >= 3;
  const rewardShown = showHours || (showBonus && draft.bonus > 0);
  return (
    <div className="mb-3 rounded-card border border-border bg-chip p-3.5 text-left">
      <div className="mb-1 font-display text-[0.62rem] font-semibold uppercase tracking-[0.1em] text-accent">The deal so far</div>
      <p className="text-[0.88rem] leading-snug text-body-2">
        <b className="text-ink">{draft.days} {draft.days === 1 ? "day" : "days"}</b>
        {" of "}
        {showMins && <b className="text-ink">{draft.mins}+ min </b>}
        {"workouts a month"}
        {rewardShown && (
          <>
            {" → earn "}
            {showHours && (
              <b className="text-ink">
                {draft.hours} {draft.hours === 1 ? "hr" : "hrs"}
              </b>
            )}
            {showBonus && draft.bonus > 0 && (
              <>
                {showHours ? " + " : ""}
                <b className="text-ink">${draft.bonus}</b>
              </>
            )}
          </>
        )}
        .
      </p>
    </div>
  );
}

function Cta({ label, onClick, disabled, className = "" }: { label: string; onClick?: () => void; disabled?: boolean; className?: string }) {
  return (
    <button
      type={onClick ? "button" : "submit"}
      onClick={onClick}
      disabled={disabled}
      className={`flex h-[52px] w-full items-center justify-center rounded-cta bg-accent font-display font-semibold text-surface transition-colors hover:bg-accent-dark disabled:opacity-50 ${className}`}
    >
      {label}
    </button>
  );
}
