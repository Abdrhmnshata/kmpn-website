/** Where KMPN Performance's dashboard is published. Not a secret: the browser frames it. */
export const PERFORMANCE_URL = (
  process.env.NEXT_PUBLIC_PERFORMANCE_URL?.trim() || "https://kmpn-performance-git-preview-kmpn.vercel.app"
).replace(/\/+$/, "");
