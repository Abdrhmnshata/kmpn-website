"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { requireAdmin } from "@/lib/admin/auth";
import { listSignups, setTeamMember } from "@/lib/supabase/admin";
import { PICKS_MAX, isDeliverableKey, isResourceKey, type AccountAccess } from "@/lib/portal/access";
import { SECTIONS, handedWith } from "@/lib/portal/layer";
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
 * just added (a resources list, say) shows now, not when the six-hour walk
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

/**
 * What one account sees of one client, linking them when they were not: all
 * the client sees ("all"), or some sections, and of its resources and
 * deliverables all or only some ("some").
 * One write, so a new account never opens more than it was given.
 */
export async function saveAccess(_: AdminState, form: FormData): Promise<AdminState> {
  await requireAdmin({ strict: true });
  const id = field(form, "client");
  const email = field(form, "email").toLowerCase();
  const scope = field(form, "scope");
  if (!id) return { error: "اختار العميل." };
  if (!EMAIL.test(email)) return { error: "الإيميل مش مظبوط." };
  if (scope !== "all" && scope !== "some") return { error: "اختار هيشوف إيه." };

  const sections = sectionsIn(form);
  if (scope === "some" && !sections.length) return { error: "اختار قسم واحد على الأقل." };

  try {
    const client = await getClient(id);
    if (!client) return { error: "العميل ده مش موجود في KC." };
    let access: AccountAccess | null = null;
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
    const linked = client.emails.includes(email);
    await setClientAccounts(
      id,
      linked
        ? client.accounts.map((a) => (a.email === email ? { email, access } : a))
        : [...client.accounts, { email, access }],
    );
    refresh({ walk: !linked });
    return { ok: true, message: linked ? "اتحفظ." : `اتربط بـ ${client.company}.` };
  } catch (err) {
    return failure(err);
  }
}

/**
 * Marks a signed-up account as on KMPN's team, or takes the mark off. Only a
 * confirmed address may get it: it opens every client's portal. Taking it off
 * works at once (the team pages ask Supabase on every visit).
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
