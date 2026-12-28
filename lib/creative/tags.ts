import type { Tag } from "./explore";

/**
 * Tags for the reports, read from how we name our ads: the first rule that
 * matches a name gives its tag. What a client sells, and what their texts may
 * not promise, is per account, by its name in the link.
 */

type Rule = [match: RegExp, tag: string];

const SHARED: Partial<Record<Tag, Rule[]>> = {
  angle: [
    [/founder/, "قصة المؤسس"],
    [/pharmac|doctor|expert/, "رأي متخصص"],
    [/problem/, "مشكلة وحل"],
    [/comparison|\bvs\b/, "مقارنة"],
    [/\bwhy\b|infographic/, "ليه البراند"],
    [/\d ?types/, "أنواع المنتج"],
    [/offer|boxes|bundle/, "عرض"],
    [/catalog/, "كتالوج"],
    [/ben[ei]?fits?/, "فوايد"],
    [/\bai\b/, "فيديو AI"],
  ],
  visual: [
    [/founder|benefits? +- +video/, "شخص بيتكلم"],
    [/\bai /, "معمول بالـ AI"],
    [/catalog/, "كتالوج متغيّر"],
    [/static|image|visual|infographic/, "تصميم ثابت"],
  ],
};

type Account = { tags?: Partial<Record<Tag, Rule[]>>; claims?: Rule[] };
const ACCOUNTS: Record<string, Account> = {
  ottroja: {
    tags: {
      product: [
        [/capsul|كبسول/, "كبسولات"],
        [/date|تمر|rutab|mufatal/, "تمور"],
        [/honey|عسل/, "عسل"],
        [/olive/, "زيت زيتون"],
        [/bundle/, "باقات"],
        [/carousel/, "أكتر من منتج"],
      ],
      angle: [[/tarshoby/, "رأي متخصص"]],
      visual: [[/tarshoby/, "شخص بيتكلم"]],
    },
    claims: [[/(^|[\s،.!])(علاج|يعالج|بيعالج|شفاء|يشفي|بيشفي|هيشفي)|يقضي على|\bcures?\b|\btreats?\b/i, "ممكن يتفهم كادعاء علاجي"]],
  },
};
const of = (slug: string): Account => (Object.hasOwn(ACCOUNTS, slug) ? ACCOUNTS[slug] : {});
const find = (rules: Rule[], text: string) => rules.find(([match]) => match.test(text))?.[1];

/** An ad's tags, from its own name. */
export function tagsOf(slug: string, name: string): Partial<Record<Tag, string>> {
  const own = of(slug).tags ?? {};
  const text = name.toLowerCase();
  const out: Partial<Record<Tag, string>> = {};
  for (const tag of ["product", "angle", "visual"] as const) {
    const hit = find([...(own[tag] ?? []), ...(SHARED[tag] ?? [])], text);
    if (hit) out[tag] = hit;
  }
  return out;
}

export const claimsIn = (slug: string, text: string) => (of(slug).claims ?? []).filter(([match]) => match.test(text)).map(([, note]) => note);
