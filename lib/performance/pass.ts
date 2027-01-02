import "server-only";
import { createHash, createPrivateKey, createPublicKey, hkdfSync, sign, type KeyObject } from "node:crypto";
import { unstable_cache } from "next/cache";
import { PERFORMANCE_URL } from "./url";

/**
 * KMPN Performance's dashboard (its own app, its own repository) opens inside
 * «تقارير الإعلانات». The portal knows who is signed in, the dashboard holds
 * the figures, and no password or shared secret is typed anywhere:
 *
 *   1. the portal signs a two-minute pass that names one client (Ed25519);
 *   2. the dashboard checks it with the public half, read from
 *      /api/performance/key, and shows that client's figures only.
 *
 * The signing key is made from a secret this site already has. Setting
 * PERFORMANCE_SIGNING_SECRET, or changing that secret, changes the key; the
 * dashboard picks the new one up by itself.
 */

const PASS_SECONDS = 120;
/** PKCS#8 wrapping of a raw 32-byte Ed25519 private key. */
const PKCS8 = Buffer.from("302e020100300506032b657004220420", "hex");

let made: { from: string; key: KeyObject; x: string; kid: string } | null = null;

function signer() {
  const seed = process.env.PERFORMANCE_SIGNING_SECRET?.trim() || process.env.NOTION_PORTAL_TOKEN?.trim();
  if (!seed) return null;
  if (made?.from !== seed) {
    const raw = Buffer.from(hkdfSync("sha256", seed, "", "kmpn-performance-pass-v1", 32));
    const key = createPrivateKey({ key: Buffer.concat([PKCS8, raw]), format: "der", type: "pkcs8" });
    const x = (createPublicKey(key).export({ format: "jwk" }) as { x: string }).x;
    made = { from: seed, key, x, kid: createHash("sha256").update(x).digest("base64url").slice(0, 12) };
  }
  return made;
}

/** The public half, for the dashboard. Null when there is nothing to sign with. */
export function performanceKey(): { kid: string; x: string } | null {
  const s = signer();
  return s && { kid: s.kid, x: s.x };
}

/** A pass to one client's figures. Whoever calls this has checked who is asking. */
export function performancePass(client: string): string | null {
  const s = signer();
  if (!s) return null;
  const claims = { iss: "kmpn-portal", aud: "kmpn-performance", sub: client, exp: Date.now() + PASS_SECONDS * 1000, kid: s.kid };
  const body = Buffer.from(JSON.stringify(claims)).toString("base64url");
  return `${body}.${sign(null, Buffer.from(body), s.key).toString("base64url")}`;
}

/**
 * Whether the dashboard answers for this client and has something to show it,
 * so the report's tab never opens on an error. Asked once a minute at most; a
 * slow or broken answer keeps the last one.
 */
const ready = unstable_cache(
  async (client: string) => {
    const pass = performancePass(client);
    if (!pass) return false;
    const res = await fetch(`${PERFORMANCE_URL}/api/embed/session`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ pass }),
      cache: "no-store",
      redirect: "manual",
      signal: AbortSignal.timeout(5000),
    });
    if (res.status >= 500) throw new Error(`[performance] ${res.status}`);
    if (!res.ok) return false;
    return ((await res.json()) as { ready?: unknown }).ready === true;
  },
  ["performance-ready-v1", PERFORMANCE_URL],
  { revalidate: 60 },
);

export const performanceReady = (client: string) => ready(client).catch(() => false);
