export function getRowLetters(rowsCount: number): string[] {
  const count = Math.max(1, Math.min(26, rowsCount));
  return Array.from({ length: count }, (_, idx) => String.fromCharCode(65 + idx));
}

export function parseVipRows(vipRows: string): Set<string> {
  return new Set(
    vipRows
      .split(",")
      .map((s) => s.trim().toUpperCase())
      .filter((s) => /^[A-Z]$/.test(s))
  );
}

export function formatSeatCode(rowLetter: string, colNumber: number): string {
  return `${rowLetter.toUpperCase()}${colNumber}`;
}

export function parseSeatCode(seatCode: string): { row: string; col: number } | null {
  const match = /^([A-Za-z])(\d{1,2})$/.exec(seatCode.trim());
  if (!match) return null;
  return { row: match[1].toUpperCase(), col: Number(match[2]) };
}

export function isSeatWithinHall(
  seatCode: string,
  rowsCount: number,
  colsCount: number
): boolean {
  const parsed = parseSeatCode(seatCode);
  if (!parsed) return false;
  const rowIndex = parsed.row.charCodeAt(0) - 65;
  return rowIndex >= 0 && rowIndex < rowsCount && parsed.col >= 1 && parsed.col <= colsCount;
}

export function getSeatTier(seatCode: string, vipRows: string): "vip" | "standard" {
  const parsed = parseSeatCode(seatCode);
  if (!parsed) return "standard";
  const vipSet = parseVipRows(vipRows);
  return vipSet.has(parsed.row) ? "vip" : "standard";
}

export function formatCurrency(cents: number): string {
  return new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency: "PHP",
    minimumFractionDigits: 2,
  }).format(cents / 100);
}

export function formatShowtimeDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(date);
}

export function formatShowtimeTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

export function generateBarcodeBars(code: string): number[] {
  const bars: number[] = [];
  for (let i = 0; i < 36; i++) {
    const ch = code.charCodeAt(i % code.length);
    const val = ((ch * (i + 7)) % 5) + 1;
    bars.push(val);
  }
  return bars;
}

export function slugifyTitle(title: string): string {
  return title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export type SeatTelemetry = {
  distanceMeters: number;
  fovDegrees: number;
  offsetMeters: number;
  offsetLabel: string;
  seatScore: number;
  tierLabel: "SWEET SPOT" | "UP CLOSE" | "WIDE VIEW" | "VIP RECLINER";
};

export function computeSeatTelemetry(
  seatCode: string,
  rowsCount: number,
  colsCount: number,
  isVip: boolean
): SeatTelemetry {
  const parsed = parseSeatCode(seatCode) ?? { row: "D", col: Math.ceil(colsCount / 2) };
  const rowIndex = Math.max(0, parsed.row.charCodeAt(0) - 65);
  const centerCol = (colsCount + 1) / 2;
  const colDelta = parsed.col - centerCol;

  const rowSpacing = 1.45;
  const seatSpacing = 0.85;
  const frontOffset = 4.8;

  const zDist = frontOffset + rowIndex * rowSpacing;
  const xOffset = colDelta * seatSpacing;
  const distanceMeters = Number(Math.hypot(zDist, xOffset).toFixed(1));

  // Screen width scales with hall columns (approx 12m - 18m).
  const screenWidth = Math.max(12, colsCount * 1.35);
  const fovRad = 2 * Math.atan(screenWidth / (2 * zDist));
  const fovDegrees = Math.round((fovRad * 180) / Math.PI);

  const absOffset = Math.abs(xOffset);
  const offsetMeters = Number(absOffset.toFixed(1));
  const offsetLabel =
    offsetMeters < 0.4
      ? "Dead centre"
      : `${offsetMeters} m ${xOffset < 0 ? "left" : "right"} of centre`;

  const idealRow = (rowsCount - 1) * 0.62;
  const rowPenalty = Math.abs(rowIndex - idealRow) * 7;
  const colPenalty = absOffset * 5.5;
  const seatScore = Math.max(48, Math.min(99, Math.round(99 - rowPenalty - colPenalty)));

  let tierLabel: SeatTelemetry["tierLabel"] = "SWEET SPOT";
  if (isVip) {
    tierLabel = "VIP RECLINER";
  } else if (rowIndex <= 1) {
    tierLabel = "UP CLOSE";
  } else if (absOffset > 3.2) {
    tierLabel = "WIDE VIEW";
  }

  return {
    distanceMeters,
    fovDegrees,
    offsetMeters,
    offsetLabel,
    seatScore,
    tierLabel,
  };
}
