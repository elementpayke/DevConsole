"use client";

import { useMemo } from "react";
import { encodeQrModules, qrSvgPath } from "@/lib/qr/qrEncode";

export function MfaQrCode({ value, label }: { value: string; label: string }) {
  const svg = useMemo(() => {
    try {
      return qrSvgPath(encodeQrModules(value));
    } catch {
      return null;
    }
  }, [value]);

  if (!svg) {
    return (
      <p className="text-[12.5px] text-muted">
        Could not draw the QR code. Enter the setup key below instead.
      </p>
    );
  }

  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${svg.size} ${svg.size}`}
      className="h-[196px] w-[196px] rounded-lg border border-line-strong bg-white p-2"
    >
      <path d={svg.path} fill="#111" />
    </svg>
  );
}
