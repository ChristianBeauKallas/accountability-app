"use client";

import { useState } from "react";
import { Input } from "./Field";

// Password field with a show/hide toggle.
export function PasswordInput(props: Omit<React.InputHTMLAttributes<HTMLInputElement>, "type" | "className">) {
  const [shown, setShown] = useState(false);
  return (
    <div className="relative">
      <Input {...props} type={shown ? "text" : "password"} className="pr-16" />
      <button
        type="button"
        onClick={() => setShown((v) => !v)}
        aria-label={shown ? "Hide password" : "Show password"}
        className="absolute inset-y-0 right-0 px-3.5 text-[0.78rem] font-semibold text-muted transition-colors hover:text-accent"
      >
        {shown ? "Hide" : "Show"}
      </button>
    </div>
  );
}
