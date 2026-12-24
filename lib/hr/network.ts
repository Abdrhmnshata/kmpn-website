/** Telling whether a visitor is on the office's network. */

/** The visitor's address; Vercel sets the header itself, so a visitor cannot write their own. */
export const visitorIp = (h: Headers) => (h.get("x-forwarded-for") ?? "").split(",")[0].trim();

/** An IPv6 network is its first four groups; every device in it has its own last four. */
function network(ip: string) {
  if (!ip.includes(":")) return ip;
  if (/^::ffff:\d+\./i.test(ip)) return ip.slice(7);
  const [head, tail = ""] = ip.toLowerCase().split("::");
  const a = head ? head.split(":") : [];
  const b = tail ? tail.split(":") : [];
  const full = ip.includes("::") ? [...a, ...Array(Math.max(0, 8 - a.length - b.length)).fill("0"), ...b] : a;
  return full.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, "")).join(":");
}

export const sameNetwork = (a: string, b: string) => Boolean(a && b) && network(a) === network(b);
