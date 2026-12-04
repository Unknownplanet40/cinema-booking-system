export type PosterTone = "amber" | "crimson" | "teal" | "slate" | "emerald" | "indigo";

const TONE_STYLES: Record<
  PosterTone,
  { bg: string; stripe: string; text: string; frame: string }
> = {
  amber: {
    bg: "#1F1910",
    stripe: "#F0B429",
    text: "#F8F3E6",
    frame: "#4A3A1E",
  },
  crimson: {
    bg: "#241316",
    stripe: "#E11D48",
    text: "#F9ECEF",
    frame: "#52252D",
  },
  teal: {
    bg: "#102124",
    stripe: "#14B8A6",
    text: "#E9F6F5",
    frame: "#23474D",
  },
  slate: {
    bg: "#171B22",
    stripe: "#94A3B8",
    text: "#F1F5F9",
    frame: "#334155",
  },
  emerald: {
    bg: "#102218",
    stripe: "#22C55E",
    text: "#ECFDF3",
    frame: "#224B34",
  },
  indigo: {
    bg: "#16192B",
    stripe: "#818CF8",
    text: "#EEF2FF",
    frame: "#31375E",
  },
};

export function MoviePosterCard({
  title,
  rating,
  durationMin,
  tone,
}: {
  title: string;
  rating: string;
  durationMin: number;
  tone: PosterTone;
}) {
  const palette = TONE_STYLES[tone] ?? TONE_STYLES.amber;
  const words = title.split(" ");
  const monogram =
    words.length >= 2
      ? `${words[0][0] ?? ""}${words[1][0] ?? ""}`.toUpperCase()
      : title.slice(0, 2).toUpperCase();

  return (
    <div
      className="relative flex aspect-[3/4] w-full flex-col justify-between overflow-hidden rounded-md border p-3 select-none"
      style={{
        backgroundColor: palette.bg,
        borderColor: palette.frame,
        color: palette.text,
      }}
      aria-hidden="true"
    >
      <div className="flex items-center justify-between text-[11px] font-medium tracking-wide">
        <span
          className="rounded px-1.5 py-0.5 font-mono-code font-semibold"
          style={{
            backgroundColor: palette.stripe,
            color: "#0D0F12",
          }}
        >
          {rating}
        </span>
        <span className="font-mono-code opacity-85">{durationMin}m</span>
      </div>

      <div className="my-auto py-2">
        <div
          className="mb-2 h-1 w-10 rounded-full"
          style={{ backgroundColor: palette.stripe }}
        />
        <p className="font-display text-lg font-bold leading-tight tracking-tight">
          {title}
        </p>
      </div>

      <div className="flex items-end justify-between border-t pt-2" style={{ borderColor: palette.frame }}>
        <span className="font-mono-code text-xs opacity-80">35MM / DCP</span>
        <span className="font-display text-2xl font-bold opacity-30">{monogram}</span>
      </div>
    </div>
  );
}
