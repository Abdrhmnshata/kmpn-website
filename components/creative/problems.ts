/** Why a sync stopped, in words for the team (the reasons of lib/creative/meta.ts). */
const TEXT: Record<string, string> = {
  setup: "توكن ميتا مش متضاف على السيرفر (META_ACCESS_TOKEN).",
  token: "توكن ميتا انتهى أو اتلغى. محتاج توكن جديد من Business Settings.",
  permission: "التوكن مالوش صلاحية على الحساب الإعلاني ده. ضيف الحساب للـ System user.",
  limit: "ميتا وقفتنا شوية من كتر الطلبات. جرّب بعد ساعة.",
  "too-much": "البيانات كتير على طلب واحد. جرّب تاني.",
  card: "وسيلة الدفع الأساسية على الحساب مش الرصيد (كارت مثلًا)، وميتا مش بتبعت الرصيد معاها. اكتبه تحت والبورتال يحسبه بعد كده.",
  busy: "فيه تحديث تاني شغّال على الحساب دلوقتي. استنى دقيقتين.",
};
export const problemText = (reason: string) => TEXT[reason] ?? "ميتا ماردتش صح. جرّب تاني بعد شوية.";
