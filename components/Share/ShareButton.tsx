"use client";

import { useState } from "react";
import { Share } from "lucide-react";
import { ShareSheet } from "@/components/Share/ShareSheet";
import type { SharePayload } from "@/lib/share";

export function ShareButton({
  payload,
  size = 22,
  className = "",
  label = "共有",
}: {
  payload: SharePayload;
  size?: number;
  className?: string;
  label?: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        aria-label={label}
        onClick={() => setOpen(true)}
        className={`flex items-center gap-2 ${className}`}
      >
        <Share size={size} strokeWidth={2} />
      </button>
      <ShareSheet open={open} payload={payload} onClose={() => setOpen(false)} />
    </>
  );
}
