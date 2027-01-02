import { performanceKey } from "@/lib/performance/pass";

export const dynamic = "force-dynamic";

/** The public half of the key that signs passes (lib/performance/pass.ts). Public on purpose. */
export function GET() {
  const key = performanceKey();
  return key
    ? Response.json(key, { headers: { "Cache-Control": "no-store" } })
    : new Response("Not found", { status: 404 });
}
