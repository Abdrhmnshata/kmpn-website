import { readFile } from "node:fs/promises";
import path from "node:path";
import { LOCAL_DIR } from "@/lib/creative/local";

/** Covers of the local store (lib/creative/local.ts), only under `next dev`. */
export async function GET(_: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const parts = (await params).path;
  if (process.env.NODE_ENV === "production" || parts.some((p) => !/^[\w-][\w.-]*$/.test(p))) {
    return new Response("Not found", { status: 404 });
  }
  const file = await readFile(path.join(LOCAL_DIR, "media", ...parts)).catch(() => null);
  return file ? new Response(new Uint8Array(file), { headers: { "content-type": "image/jpeg" } }) : new Response("Not found", { status: 404 });
}
