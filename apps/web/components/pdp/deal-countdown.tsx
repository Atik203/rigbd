"use client";

import { useEffect, useState } from "react";
import { Clock } from "lucide-react";

import { formatDhakaDate } from "@/lib/offers";

function remainingLabel(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return "";
  const totalMinutes = Math.floor(ms / 60000);
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) return `${days}d ${hours}h left`;
  if (hours > 0) return `${hours}h ${minutes}m left`;
  return `${Math.max(1, minutes)}m left`;
}

/** Live countdown for a time-boxed offer; hides the remaining-time text once expired. */
export function DealCountdown({ endsAt }: { endsAt: string }) {
  const [label, setLabel] = useState("");

  useEffect(() => {
    const tick = () => setLabel(remainingLabel(Date.parse(endsAt) - Date.now()));
    tick();
    const id = window.setInterval(tick, 30000);
    return () => window.clearInterval(id);
  }, [endsAt]);

  return (
    <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs font-semibold text-sale" aria-live="off">
      <Clock className="size-3.5 shrink-0" aria-hidden="true" />
      <span>Offer ends {formatDhakaDate(endsAt)}</span>
      {label ? (
        <span className="font-mono font-semibold" suppressHydrationWarning>
          · {label}
        </span>
      ) : null}
    </p>
  );
}
