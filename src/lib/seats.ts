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
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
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
