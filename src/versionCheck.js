export const APP_VERSION = typeof __APP_VERSION__ !== "undefined" ? __APP_VERSION__ : "dev";
export const BUILD_TIME = typeof __BUILD_TIME__ !== "undefined" ? __BUILD_TIME__ : "";

const GUARD_KEY = "tt_reloaded_for_v";

function isTyping() {
  const el = document.activeElement;
  if (!el) return false;
  const tag = el.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable;
}

function triggerReload(nextVersion) {
  try {
    if (sessionStorage.getItem(GUARD_KEY) === nextVersion) return;
    sessionStorage.setItem(GUARD_KEY, nextVersion);
  } catch (_) {}
  // Force a fresh fetch of index.html + new hashed assets
  const url = new URL(window.location.href);
  url.searchParams.set("_v", String(Date.now()));
  window.location.replace(url.toString());
}

export function startAutoUpdate() {
  if (typeof window === "undefined" || APP_VERSION === "dev") return () => {};
  // Clean up our one-time _v cache-bust param from the URL bar after reload
  try {
    const u = new URL(window.location.href);
    if (u.searchParams.has("_v")) {
      u.searchParams.delete("_v");
      window.history.replaceState(null, "", u.pathname + u.search + u.hash);
    }
  } catch (_) {}

  let pendingVersion = null;
  let checking = false;

  async function check() {
    if (checking || document.visibilityState === "hidden") return;
    checking = true;
    try {
      const res = await fetch("/version.json?t=" + Date.now(), {
        cache: "no-store",
        headers: { "Cache-Control": "no-cache" },
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data && data.version && data.version !== APP_VERSION) {
        if (isTyping()) {
          pendingVersion = data.version;
        } else {
          triggerReload(data.version);
        }
      }
    } catch (_) {
      // offline or transient error — ignore and try next cycle
    } finally {
      checking = false;
    }
  }

  const onVis = () => { if (document.visibilityState === "visible") check(); };
  const onFocus = () => check();
  const onPageShow = (e) => { if (e.persisted) check(); };
  const onBlurCapture = () => {
    if (pendingVersion && !isTyping()) triggerReload(pendingVersion);
  };

  const t0 = setTimeout(check, 1500);
  const iv = setInterval(check, 60000);
  document.addEventListener("visibilitychange", onVis);
  window.addEventListener("focus", onFocus);
  window.addEventListener("pageshow", onPageShow);
  document.addEventListener("focusout", onBlurCapture);

  return () => {
    clearTimeout(t0);
    clearInterval(iv);
    document.removeEventListener("visibilitychange", onVis);
    window.removeEventListener("focus", onFocus);
    window.removeEventListener("pageshow", onPageShow);
    document.removeEventListener("focusout", onBlurCapture);
  };
}
