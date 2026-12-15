/**
 * What a browser says about the device it runs on, for the activity log.
 * Names only what the browser really tells: an iPhone never says which
 * iPhone, and Chrome on Android sends its model only when asked (the hints
 * from components/portal/VisitPing.tsx).
 */
export type DeviceType = "phone" | "tablet" | "desktop";

export type Device = {
  type: DeviceType;
  /** "iPhone", "Samsung SM-S918B"; null on a computer or when the phone hides it. */
  device: string | null;
  os: string | null;
  browser: string | null;
};

export type DeviceHints = { model?: string; platformVersion?: string; touch?: boolean };

/** In-app browsers first, then the ones that also call themselves Chrome or Safari. */
const BROWSERS: [RegExp, string][] = [
  [/\bInstagram\b/, "Instagram"],
  [/\bFBA[NV]\b|\bFB_IAB\b/, "Facebook"],
  [/\bLinkedInApp\b/, "LinkedIn"],
  [/\bWhatsApp\b/, "WhatsApp"],
  [/\bGSA\//, "Google app"],
  [/\bEdg(?:e|A|iOS)?\//, "Edge"],
  [/\bOPR\/|\bOPiOS\//, "Opera"],
  [/\bSamsungBrowser\//, "Samsung Internet"],
  [/\bFirefox\/|\bFxiOS\//, "Firefox"],
  [/\bChrome\/|\bCriOS\//, "Chrome"],
  [/\bSafari\//, "Safari"],
];

const major = (version?: string) => version?.match(/^\d+/)?.[0] ?? "";
const named = (name: string, version: string) => (version ? `${name} ${version}` : name);

/**
 * Since iOS 26 every browser writes "OS 18" whatever the phone runs; only
 * Safari still tells, in "Version/". Others that say 18 are left without one.
 */
function appleVersion(ua: string) {
  const os = Number(ua.match(/ OS (\d+)_/)?.[1] ?? 0);
  const safari = Number(ua.match(/\bVersion\/(\d+)/)?.[1] ?? 0);
  if (safari > os) return String(safari);
  return os && (os !== 18 || safari) ? String(os) : "";
}

/** Chrome without the hint writes "Android 10; K" for every phone: "K" is not a model. */
function androidModel(ua: string, hint?: string) {
  const fromUa = ua.match(/Android [^;)]+; ([^;)]+?)(?: Build\/[^;)]*)?[;)]/)?.[1]?.trim();
  const model = hint?.trim() || (fromUa && fromUa !== "K" ? fromUa : "");
  if (!model) return null;
  return /^(SM|GT)-/i.test(model) ? `Samsung ${model}` : model;
}

export function readDevice(ua: string, hints: DeviceHints = {}): Device {
  const browser = BROWSERS.find(([re]) => re.test(ua))?.[1] ?? null;

  if (/iPhone|iPod/.test(ua)) {
    return { type: "phone", device: "iPhone", os: named("iOS", appleVersion(ua)), browser };
  }
  if (/iPad/.test(ua) || (/Macintosh/.test(ua) && hints.touch)) {
    return { type: "tablet", device: "iPad", os: named("iPadOS", appleVersion(ua)), browser };
  }
  if (/Android/.test(ua)) {
    const frozen = /Android 10; K\b/.test(ua);
    const version = major(hints.platformVersion) || (frozen ? "" : major(ua.match(/Android (\d+)/)?.[1]));
    return {
      type: /Mobile/.test(ua) ? "phone" : "tablet",
      device: androidModel(ua, hints.model),
      os: named("Android", version),
      browser,
    };
  }
  // Windows 11 still writes "Windows NT 10.0"; its hint starts at 13.
  const win = Number(major(hints.platformVersion));
  const os = /Windows/.test(ua)
    ? named("Windows", win >= 13 ? "11" : win > 0 ? "10" : "")
    : /Macintosh/.test(ua)
      ? "macOS"
      : /CrOS/.test(ua)
        ? "ChromeOS"
        : /Linux/.test(ua)
          ? "Linux"
          : null;
  return { type: "desktop", device: null, os, browser };
}
