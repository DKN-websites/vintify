/** UK dates and tax years. Pure functions, shared by the server and the browser. */
const UK_DATE = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" });

/** The UK date (YYYY-MM-DD) of a time from the database, which is UTC, or a date typed by the user, which is left alone. */
export function ukDate(s: string | Date): string {
  if (typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  return UK_DATE.format(typeof s === "string" ? new Date(s.includes("T") ? s : s.replace(" ", "T") + "Z") : s);
}

/** The first day of the UK tax year a date falls in: 6 April. */
export function taxYearStart(date: string): string {
  const year = Number(date.slice(0, 4));
  return `${date.slice(5) >= "04-06" ? year : year - 1}-04-06`;
}

/** "2026/27" for a tax year that starts on 6 April 2026. */
export const taxYearName = (start: string) => `${start.slice(0, 4)}/${String((Number(start.slice(0, 4)) + 1) % 100).padStart(2, "0")}`;
