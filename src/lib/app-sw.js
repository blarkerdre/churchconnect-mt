// The only place the app's service worker (/sw.js: offline copy + notifications)
// is registered. It must never run in development or in Lovable previews, where
// a cached copy of the app would hide new changes.
const SW_PATH = "/sw.js";
const PREVIEW_DOMAINS = [".lovable.app", ".gpt-eng.com", ".gptengineer.run"];
const PREVIEW_LABEL = /^(?:id-preview|preview)(?:-[a-z0-9]+)?--.+$/;
const DEV_PROJECT_LABEL = /^project--[0-9a-f-]+-dev$/;

function isOrUnder(hostname, domain) {
  return hostname === domain || hostname.endsWith(`.${domain}`);
}

export function appSwAllowed({ prod, framed, hostname, search }) {
  if (!prod || framed) return false;
  const host = String(hostname || "").toLowerCase();
  const label = host.split(".")[0];
  if (PREVIEW_DOMAINS.some((d) => host.endsWith(d)) && (PREVIEW_LABEL.test(label) || DEV_PROJECT_LABEL.test(label))) return false;
  if (isOrUnder(host, "lovableproject.com") || isOrUnder(host, "lovableproject-dev.com") || isOrUnder(host, "beta.lovable.dev")) return false;
  if (new URLSearchParams(search || "").get("sw") === "off") return false;
  return true;
}

function allowedHere() {
  let framed = true;
  try { framed = window.self !== window.top; } catch { framed = true; }
  return appSwAllowed({
    prod: import.meta.env.PROD,
    framed,
    hostname: window.location.hostname,
    search: window.location.search,
  });
}

async function removeAppWorkers() {
  const regs = await navigator.serviceWorker.getRegistrations();
  await Promise.allSettled(
    regs
      .filter((reg) => {
        const worker = reg.active || reg.waiting || reg.installing;
        try { return worker && new URL(worker.scriptURL).pathname === SW_PATH; } catch { return false; }
      })
      .map((reg) => reg.unregister()),
  );
}

/** Registers the app's service worker where that is safe; returns it, or null. */
export async function ensureAppServiceWorker() {
  try {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return null;
    if (!allowedHere()) {
      await removeAppWorkers();
      return null;
    }
    return await navigator.serviceWorker.register(SW_PATH, { scope: "/" });
  } catch {
    return null;
  }
}

/** Keeps a fresh copy of a page so it can open without internet. */
export async function keepPageForOffline(path) {
  try {
    const reg = await ensureAppServiceWorker();
    if (!reg || !("caches" in window) || navigator.onLine === false) return false;
    await navigator.serviceWorker.ready;
    const cache = await caches.open("app-pages");
    await cache.add(new Request(path, { cache: "reload" }));
    return true;
  } catch {
    return false;
  }
}
