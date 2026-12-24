/** Reading the HR forms on the server. */

export type ActState = { ok?: boolean; error?: string; message?: string };

export const field = (form: FormData, name: string) => String(form.get(name) ?? "").trim();

/** A number, or null when the field is empty or not one. Arabic digits count. */
export function num(form: FormData, name: string): number | null {
  const raw = field(form, name)
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660))
    .replace(/٫/g, ".")
    .replace(/[,٬\s]/g, "");
  if (!raw) return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

export const isDay = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));
export const dayOf = (form: FormData, name: string) => (isDay(field(form, name)) ? field(form, name) : null);
export const isMonth = (v: string) => /^\d{4}-(0[1-9]|1[0-2])$/.test(v);
export const isTime = (v: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(v);

/** Whether an uploaded file's path is one of ours, under this person. */
export const isFilePath = (path: string, employeeId: string) =>
  path.startsWith(`${employeeId}/`) && /^[0-9a-f-]{36}\.(pdf|jpg|png|webp)$/.test(path.slice(employeeId.length + 1));
