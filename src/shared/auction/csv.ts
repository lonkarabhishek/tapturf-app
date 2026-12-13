// Copied from the website repo lonkarabhishek/turfer, tapturf-next/lib/auction/sheet.ts (toCsv only) at 1169cd6. Keep in step with it.
import type { Cell } from "./xlsx";

/** Rows as a CSV file (the website's toCsv): a cell starting with = + - @ is kept as text, so a spreadsheet never runs it. */
export function toCsv(rows: Cell[][]): string {
  const cell = (v: Cell) => {
    if (v === null) return "";
    if (typeof v === "number") return String(v);
    const s = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}
