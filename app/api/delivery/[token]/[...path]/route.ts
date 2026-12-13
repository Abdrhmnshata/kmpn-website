import { openDeliveryLink, readDeliveryFile, servable } from "@/lib/portal/client-deliveries";

/**
 * A file of a deliverable the team made (a blog, a map, a PDF), behind a
 * signed link the portal hands only to that client and the director (see
 * lib/portal/client-deliveries.ts). Relative links inside a page keep the
 * token, so a site's own pages, styles and pictures load too.
 *
 * A page is someone's HTML with its own scripts, so it never runs as
 * kmpn.agency: it carries a sandbox, in the portal's frame and opened on its
 * own alike, with no access to the site's cookies or storage. A PDF has no
 * sandbox: browsers will not show a PDF in one.
 */

const TYPES: Record<string, string> = {
  html: "text/html; charset=utf-8",
  css: "text/css; charset=utf-8",
  js: "text/javascript; charset=utf-8",
  json: "application/json",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  svg: "image/svg+xml",
  ico: "image/x-icon",
  woff2: "font/woff2",
  pdf: "application/pdf",
};

const notFound = () => new Response("Not found", { status: 404 });

export async function GET(_: Request, { params }: { params: Promise<{ token: string; path: string[] }> }) {
  const { token, path } = await params;
  const found = openDeliveryLink(token);
  const file = path.map((p) => decodeURIComponent(p)).join("/");
  if (!found || !servable(found.item, file)) return notFound();

  const ext = file.split(".").pop()!.toLowerCase();
  const type = TYPES[ext];
  if (!type) return notFound();

  const upstream = await readDeliveryFile(found.item.key, file).catch((err) => {
    console.error(`[delivery:${found.item.key}]`, err);
    return null;
  });
  if (!upstream) return notFound();

  const headers: Record<string, string> = {
    "content-type": type,
    // Pages are asked for again every time (the team updates them); their files are kept a few minutes.
    "cache-control": ext === "html" ? "private, no-cache" : "private, max-age=300",
    "x-robots-tag": "noindex",
  };
  if (ext === "html") {
    headers["content-security-policy"] = "sandbox allow-scripts allow-popups allow-popups-to-escape-sandbox allow-forms";
  }
  if (found.item.kind === "files") {
    const name = found.item.options.find((o) => o.file?.path === file)?.file?.name ?? file;
    headers["content-disposition"] = `inline; filename="${name}"`;
  }
  return new Response(upstream.body, { headers });
}
