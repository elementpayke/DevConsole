"use client";

import type { InputHTMLAttributes } from "react";

export function MfaCodeInput({
  className = "",
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      inputMode={props.inputMode ?? "numeric"}
      autoComplete={props.autoComplete ?? "one-time-code"}
      className={`w-full box-border rounded-lg border border-line-strong px-3.5 py-2.5 font-sans text-[13.5px] tracking-[0.2em] ${className}`}
    />
  );
}
