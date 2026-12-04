"use client";

import { useState } from "react";

export type PosterTone = "amber" | "crimson" | "teal" | "slate" | "emerald" | "indigo";

const TONE_STYLES: Record<
  PosterTone,
  { bg: string; stripe: string; text: string; frame: string }
> = {
  amber: { bg: "#1F1910", stripe: "#F59E0B", text: "#F8F3E6", frame: "#4A3A1E" },
  crimson: { bg: "#241316", stripe: "#E11D48", text: "#F9ECEF", frame: "#52252D" },
  teal: { bg: "#102124", stripe: "#14B8A6", text: "#E9F6F5", frame: "#23474D" },
  slate: { bg: "#171B22", stripe: "#94A3B8", text: "#F1F5F9", frame: "#334155" },
  emerald: { bg: "#102218", stripe: "#22C55E", text: "#ECFDF3", frame: "#224B34" },
  indigo: { bg: "#16192B", stripe: "#818CF8", text: "#EEF2FF", frame: "#31375E" },
};

export function MoviePosterCard({
  title,
  rating,
  durationMin,
  tone,
  posterUrl,
}: {
  title: string;
  rating: string;
  durationMin: number;
  tone: PosterTone;
  posterUrl?: string | null;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const palette = TONE_STYLES[tone] ?? TONE_STYLES.amber;

  if (posterUrl && !imgFailed) {
    return (
      <div className="relative aspect-[2/3] w-full overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)]">
        <img
          src={posterUrl}
          alt={`${title} poster`}
          width={300}
          height={450}
          loading="lazy"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className="relative flex aspect-[2/3] w-full flex-col justify-between overflow-hidden rounded-lg border p-3 select-none"
      style={{ backgroundColor: palette.bg, borderColor: palette.frame, color: palette.text }}
      aria-hidden="true"
    >
      <div className="flex items-center justify-between text-[11px] font-medium">
        <span
          className="rounded px-1.5 py-0.5 font-mono-code font-semibold"
          style={{ backgroundColor: palette.stripe, color: "#090B10" }}
        >
          {rating}
        </span>
        <span className="font-mono-code opacity-85">{durationMin}m</span>
      </div>
      <p className="font-display text-lg font-bold leading-tight">{title}</p>
      <span className="font-mono-code text-xs opacity-75">CINEVIEW DCP</span>
    </div>
  );
}
