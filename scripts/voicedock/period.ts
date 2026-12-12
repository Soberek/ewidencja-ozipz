import { CliError } from "./database";

/** „1-3”, „10”, „1,2,3”, „kwartal 4” / „q4”, „polrocze 1”, „rok” → lista miesięcy. */
export function parseMonths(value: string | boolean | undefined, year: number): number[] {
  if (value === undefined || value === true || value === "rok") {
    // Bez wskazania: bieżący rok → do bieżącego miesiąca, inne lata → cały rok.
    const now = new Date();
    const last = year === now.getFullYear() ? now.getMonth() + 1 : 12;
    return Array.from({ length: last }, (_, i) => i + 1);
  }
  const v = String(value).toLowerCase().replace(/\s+/g, " ").trim();
  const q = v.match(/^(?:kwartal|kwartał|q) ?([1-4])$/);
  if (q) {
    const s = (Number(q[1]) - 1) * 3 + 1;
    return [s, s + 1, s + 2];
  }
  const h = v.match(/^(?:polrocze|półrocze|h) ?([12])$/);
  if (h) return h[1] === "1" ? [1, 2, 3, 4, 5, 6] : [7, 8, 9, 10, 11, 12];
  const months = new Set<number>();
  for (const part of v.split(",")) {
    const r = part.trim().match(/^(\d{1,2})(?:-(\d{1,2}))?$/);
    if (!r) throw new CliError(`Nieczytelne miesiące „${value}”. Przykłady: 10, 1-3, kwartal 2, polrocze 1.`);
    const a = Number(r[1]);
    const b = r[2] ? Number(r[2]) : a;
    for (let m = Math.min(a, b); m <= Math.max(a, b); m++) if (m >= 1 && m <= 12) months.add(m);
  }
  if (!months.size) throw new CliError("Brak miesięcy w zakresie 1–12.");
  return [...months].sort((x, y) => x - y);
}
