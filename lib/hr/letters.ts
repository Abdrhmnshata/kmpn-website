import type { Rules } from "./rules";
import type { Person } from "./types";

/** Filling a letter's words. What is still missing is named, so a letter never goes out with a blank. */

export const LETTER_VARS: Record<string, string> = {
  EMPLOYEE_NAME: "اسم الموظف",
  EMPLOYEE_POSITION: "الوظيفة",
  JOINING_DATE: "تاريخ التعيين",
  LAST_WORKING_DATE: "آخر يوم عمل",
  NATIONAL_ID: "الرقم القومي",
  SALARY: "المرتب الأساسي",
  DIRECT_MANAGER: "المدير المباشر",
  DESTINATION: "الجهة الموجّه لها",
  COMPANY_NAME: "اسم الشركة الرسمي بلغة الخطاب (من الإعدادات)",
  DETAILS: "التفاصيل",
};

const DATE = {
  ar: new Intl.DateTimeFormat("ar-EG-u-nu-latn", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }),
  en: new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }),
};
export const letterDate = (day: string | null, lang: "ar" | "en") => (day ? DATE[lang].format(new Date(`${day}T00:00:00Z`)) : "");

export function letterValues(x: {
  person: Person;
  lang: "ar" | "en";
  rules: Rules;
  destination: string;
  details: string;
  nationalId: string;
  end: string | null;
  salary: number;
  manager: string;
}): Record<string, string> {
  const { person: p, lang } = x;
  return {
    EMPLOYEE_NAME: p.name,
    EMPLOYEE_POSITION: p.position,
    JOINING_DATE: letterDate(p.start, lang),
    LAST_WORKING_DATE: letterDate(x.end, lang),
    NATIONAL_ID: x.nationalId,
    SALARY: x.salary ? new Intl.NumberFormat("en-US").format(x.salary) : "",
    DIRECT_MANAGER: x.manager,
    DESTINATION: x.destination,
    COMPANY_NAME: x.rules.company[lang],
    DETAILS: x.details,
  };
}

/** Puts in what is known; the rest stays as {NAME}. */
export const fillLetter = (body: string, values: Record<string, string>) =>
  body.replace(/\{([A-Z_]+)\}/g, (whole, key: string) => values[key] || whole);

/** Names of what a letter still lacks. */
export const missingIn = (body: string) =>
  [...new Set([...body.matchAll(/\{([A-Z_]+)\}/g)].map((m) => LETTER_VARS[m[1]] ?? m[1]))];
