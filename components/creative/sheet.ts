type Value = string | number | null;

/** A value that a spreadsheet will not take for a formula. */
const plain = (v: Value) => {
  if (typeof v === "number") return String(Math.round(v * 10000) / 10000);
  const s = v ?? "";
  return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
};
const cell = (v: Value) => (typeof v === "number" ? plain(v) : `"${plain(v).replace(/"/g, '""')}"`);

/** A table to paste into a sheet. */
export const asPaste = (rows: Value[][]) => rows.map((r) => r.map((v) => plain(v).replace(/\s+/g, " ")).join("\t")).join("\n");

/** Saves a table as a file that Excel opens. */
export function saveSheet(rows: Value[][], name: string) {
  // The mark at the start is what makes Excel read the Arabic.
  const blob = new Blob(["\ufeff", rows.map((r) => r.map(cell).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${name}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
