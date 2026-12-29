"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { requireAdmin } from "@/lib/admin/auth";
import { listSignups, setClientsAccess, setRequest, setTeamMember } from "@/lib/supabase/admin";
import { PICKS_MAX, isDeliverableKey, isResourceKey, type AccountAccess } from "@/lib/portal/access";
import { REQUEST_MAX } from "@/lib/portal/doors";
import { SECTIONS, handedWith } from "@/lib/portal/layer";
import { solutionChoices } from "@/lib/solutions/choices";
import { TEAM_TAG, setGrant } from "@/lib/solutions/team";
import {
  getClient,
  saveTicket,
  setClientAccounts,
  setClientSections,
  type TicketStatus,
} from "@/lib/portal/notion";

/**
 * The director's changes, written to Notion (the portal's source of truth).
 * Every action checks the director again: a server action is a public POST
 * endpoint, whatever page its form sits on.
 */

export type AdminState = { ok?: boolean; error?: string; message?: string };

// No brackets: they hold what an account may see (lib/portal/access.ts).
const EMAIL = /^[^\s@,;،[\]]+@[^\s@,;،[\]]+\.[^\s@,;،[\]]+$/;
const TICKET_STATUSES: TicketStatus[] = ["new", "progress", "answered", "closed"];

function failure(err: unknown): AdminState {
  const status = (err as { status?: number } | null)?.status;
  if (status === 403) {
    return {
      error: "نوشن رفض التعديل: فعّل «Update content» لـ KMPN Portal من إعدادات الـ Integrations في نوشن.",
    };
  }
  if (status === 404) return { error: "الصفحة دي مش موجودة أو مش متوصلة بـ KMPN Portal." };
  console.error("[admin]", err instanceof Error ? err.message : err);
  return { error: "حصل خطأ ومتحفظش التعديل. جرّب تاني." };
}

/**
 * Clients see a change on their next visit, and /admin shows it at once.
 * Saving also walks the clients' Notion pages again, so a database the team
 * just added (a resources list, say) shows now, not when the hourly walk
 * in lib/portal/notion.ts runs out. `walk: false` skips that, the heaviest
 * read there is, for changes that only touch who sees what.
 */
function refresh({ walk = true } = {}) {
  revalidateTag("admin");
  revalidateTag("portal-access");
  revalidateTag("portal-data");
  if (walk) revalidateTag("portal-sources");
  revalidatePath("/admin", "layout");
}

const field = (form: FormData, name: string) => String(form.get(name) ?? "").trim();

/** The sections ticked, in menu order. */
function sectionsIn(form: FormData) {
  const ticked = new Set(form.getAll("section").map(String));
  return SECTIONS.filter((s) => ticked.has(s));
}

export async function linkEmail(_: AdminState, form: FormData): Promise<AdminState> {
  await requireAdmin({ strict: true });
  const id = field(form, "client");
  const email = field(form, "email").toLowerCase();
  if (!id) return { error: "اختار العميل." };
  if (!EMAIL.test(email)) return { error: "الإيميل مش مظبوط." };
  try {
    const client = await getClient(id);
    if (!client) return { error: "العميل ده مش موجود في KC." };
    if (client.emails.includes(email)) return { ok: true, message: `مربوط بالفعل بـ ${client.company}.` };
    await setClientAccounts(id, [...client.accounts, { email, access: null }]);
    refresh();
    return { ok: true, message: `اتربط بـ ${client.company}.` };
  } catch (err) {
    return failure(err);
  }
}

export async function unlinkEmail(_: AdminState, form: FormData): Promise<AdminState> {
  await requireAdmin({ strict: true });
  const id = field(form, "client");
  const email = field(form, "email").toLowerCase();
  try {
    const client = await getClient(id);
    if (!client) return { error: "العميل ده مش موجود في KC." };
    await setClientAccounts(
      id,
      client.accounts.filter((a) => a.email !== email),
    );
    refresh();
    return { ok: true, message: `اتشال من ${client.company}.` };
  } catch (err) {
    return failure(err);
  }
}

/** Whether the account with this address was given a solution that holds this client's data. */
async function hasSolution(client: string, email: string): Promise<boolean> {
  const [signups, choices] = await Promise.all([listSignups(), solutionChoices()]);
  const account = signups?.find((s) => s.email.toLowerCase() === email);
  const given = account ? choices.given(account.id) : [];
  return choices.ofClient(client).some((s) => given.includes(s.id));
}

/**
 * The solutions chosen while linking an account to a client: `give` ticked,
 * `keep` left unticked, which takes back one it was given before. Only ones
 * that hold this client's data, and only for a confirmed account.
 */
async function giveWithLink(form: FormData, client: string, email: string, by: string): Promise<void> {
  const give = form.getAll("give").map(String);
  const keep = form.getAll("keep").map(String);
  if (!give.length && !keep.length) return;
  const [signups, choices] = await Promise.all([listSignups(), solutionChoices()]);
  const account = signups?.find((s) => s.email.toLowerCase() === email);
  if (!account?.verified) throw new Error("no confirmed account for the solutions");
  const possible = choices.ofClient(client).map((s) => s.id);
  if (![...give, ...keep].every((s) => possible.includes(s))) throw new Error("a solution without this client's data");
  const had = choices.given(account.id);
  for (const s of give) if (!had.includes(s)) await setGrant(s, account.id, true, by);
  for (const s of keep) if (had.includes(s)) await setGrant(s, account.id, false, by);
  revalidateTag(TEAM_TAG);
  revalidatePath("/team/solutions", "layout");
  revalidatePath("/portal", "layout");
}

/**
 * What one account sees of one client, linking them when they were not: all
 * the client sees ("all"), some sections, and of its resources and
 * deliverables all or only some ("some"), or no section, only the solutions
 * it is given ("none").
 * One write, so a new account never opens more than it was given.
 */
export async function saveAccess(_: AdminState, form: FormData): Promise<AdminState> {
  const me = await requireAdmin({ strict: true });
  const id = field(form, "client");
  const email = field(form, "email").toLowerCase();
  const scope = field(form, "scope");
  if (!id) return { error: "اختار العميل." };
  if (!EMAIL.test(email)) return { error: "الإيميل مش مظبوط." };
  if (scope !== "all" && scope !== "some" && scope !== "none") return { error: "اختار هيشوف إيه." };

  const sections = sectionsIn(form);
  if (scope === "some" && !sections.length) return { error: "اختار قسم واحد على الأقل." };

  try {
    const client = await getClient(id);
    if (!client) return { error: "العميل ده مش موجود في KC." };
    const linked = client.emails.includes(email);
    // Nothing at all would leave them an empty portal.
    if (scope === "none" && !form.getAll("give").length && !(linked && (await hasSolution(id, email)))) {
      return { error: "كده مش هيشوف حاجة. علّم له على حل واحد على الأقل الأول." };
    }
    let access: AccountAccess | null = scope === "none" ? { sections: [], resources: null, deliverables: null } : null;
    if (scope === "some") {
      const picked = (name: string, valid: (key: string) => boolean) =>
        field(form, `${name}s`) === "some" ? [...new Set(form.getAll(name).map(String).filter(valid))] : null;
      const resources = sections.includes("resources") ? picked("resource", isResourceKey) : null;
      const deliverables = sections.includes(handedWith(client.open)) ? picked("deliverable", isDeliverableKey) : null;
      if (resources && !resources.length) return { error: "اختار مورد واحد على الأقل، أو خليها كل الموارد." };
      if (deliverables && !deliverables.length) return { error: "اختار تسليم واحد على الأقل، أو خليها كل التسليمات." };
      if (Math.max(resources?.length ?? 0, deliverables?.length ?? 0) > PICKS_MAX) {
        return { error: `أقصى عدد ${PICKS_MAX} في القايمة. لو محتاج أكتر، اختار الكل.` };
      }
      access = { sections, resources, deliverables };
    }
    await setClientAccounts(
      id,
      linked
        ? client.accounts.map((a) => (a.email === email ? { email, access } : a))
        : [...client.accounts, { email, access }],
    );
    refresh({ walk: !linked });
    // After the link, which stands whatever happens here: what is left is one tick below.
    try {
      await giveWithLink(form, id, email, me.email);
    } catch (err) {
      console.error("[admin] solutions:", err instanceof Error ? err.message : err);
      return { error: `اتربط بـ ${client.company}، بس الحلول ما اتحفظتش. اختارها من «الحلول اللي يشوفها» تحت.` };
    }
    return { ok: true, message: linked ? "اتحفظ." : `اتربط بـ ${client.company}.` };
  } catch (err) {
    return failure(err);
  }
}

/**
 * Marks a signed-up account as on KMPN's team, or takes the mark off, and the
 * clients with it. Only a confirmed address may get it. It opens no client's
 * portal: that is setClients. Taking it off works at once (the team pages ask
 * Supabase on every visit).
 */
export async function setTeam(_: AdminState, form: FormData): Promise<AdminState> {
  await requireAdmin({ strict: true });
  const id = field(form, "id");
  const on = field(form, "team") === "1";
  if (!id) return { error: "الحساب مش موجود." };
  try {
    const account = (await listSignups())?.find((s) => s.id === id);
    if (!account) return { error: "الحساب مش موجود، أو مفتاح Supabase مش متضاف." };
    if (on && !account.verified) return { error: "لازم يأكد إيميله الأول." };
    await setTeamMember(id, on);
    revalidateTag("admin-signups");
    revalidatePath("/admin", "layout");
    return { ok: true, message: on ? "بقى من فريق كامبين." : "اتشال من الفريق." };
  } catch (err) {
    console.error("[admin] team:", err instanceof Error ? err.message : err);
    return { error: "حصل خطأ ومتحفظش التعديل. جرّب تاني." };
  }
}

/**
 * Opens every client's portal and the activity log for one account (the
 * account managers), or closes them. Opening puts it on the team, so only a
 * confirmed address may get it. Closing works at once and leaves it on the team.
 */
export async function setClients(_: AdminState, form: FormData): Promise<AdminState> {
  await requireAdmin({ strict: true });
  const id = field(form, "id");
  const on = field(form, "clients") === "1";
  if (!id) return { error: "الحساب مش موجود." };
  try {
    const account = (await listSignups())?.find((s) => s.id === id);
    if (!account) return { error: "الحساب مش موجود، أو مفتاح Supabase مش متضاف." };
    if (on && !account.verified) return { error: "لازم يأكد إيميله الأول." };
    await setClientsAccess(id, on);
    revalidateTag("admin-signups");
    revalidatePath("/admin", "layout");
    return { ok: true, message: on ? "بقى يشوف كل العملاء." : "اتقفلت عنه بوابات العملاء." };
  } catch (err) {
    console.error("[admin] clients:", err instanceof Error ? err.message : err);
    return { error: "حصل خطأ ومتحفظش التعديل. جرّب تاني." };
  }
}

/**
 * Answers what someone asked for at «الأبواب» with a no and why («note»),
 * which they read on their door and may send again, or closes it («done»: a new project
 * the team has called about). A yes has no action of its own: linking the
 * account to a client or a partner, or putting it on the team, opens the door.
 */
export async function answerRequest(_: AdminState, form: FormData): Promise<AdminState> {
  await requireAdmin({ strict: true });
  const id = field(form, "id");
  const done = field(form, "answer") === "done";
  const reason = field(form, "reason").slice(0, REQUEST_MAX.reason);
  if (!done && !reason) return { error: "اكتب له يعدّل إيه." };
  try {
    const request = (await listSignups())?.find((s) => s.id === id)?.request;
    if (!request) return { error: "الطلب ده مش موجود. اعمل refresh." };
    // Changed since the page was opened: not answered unseen.
    if (request.at !== field(form, "at")) return { error: "الطلب اتغيّر. اعمل refresh وراجعه تاني." };
    await setRequest(id, done ? null : { ...request, status: "declined", reason });
    revalidateTag("admin-signups");
    revalidatePath("/admin", "layout");
    return { ok: true, message: done ? "اتقفل الطلب." : "ملاحظتك هتظهر على بابه." };
  } catch (err) {
    console.error("[admin] request:", err instanceof Error ? err.message : err);
    return { error: "حصل خطأ ومتحفظش التعديل. جرّب تاني." };
  }
}

export async function saveSections(_: AdminState, form: FormData): Promise<AdminState> {
  await requireAdmin({ strict: true });
  const id = field(form, "client");
  const reset = field(form, "reset") === "1";
  const sections = sectionsIn(form);
  if (!reset && !sections.length) return { error: "اختار قسم واحد على الأقل، أو رجّع الافتراضي." };
  try {
    const client = await getClient(id);
    if (!client) return { error: "العميل ده مش موجود في KC." };
    await setClientSections(id, reset ? null : sections);
    refresh();
    return { ok: true, message: reset ? "رجع للأقسام الافتراضية." : "اتحفظ." };
  } catch (err) {
    return failure(err);
  }
}

export async function updateTicket(_: AdminState, form: FormData): Promise<AdminState> {
  await requireAdmin({ strict: true });
  const id = field(form, "ticket");
  const status = field(form, "status") as TicketStatus;
  const reply = field(form, "reply").slice(0, 2000);
  if (!id || !TICKET_STATUSES.includes(status)) return { error: "اختار حالة التذكرة." };
  try {
    await saveTicket(id, { status, reply });
    refresh();
    return { ok: true, message: "اتحفظ، والعميل هيشوفه في البوابة." };
  } catch (err) {
    return failure(err);
  }
}
