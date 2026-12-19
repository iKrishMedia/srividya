// Local, per-device PDF cache.
// Once a book has been opened (or a local PDF attached) on this device, its PDF Blob lives in
// IndexedDB ("tantra_pdf_cache" / store "pdfs"). Later opens read it from there and never touch Google Drive.
// A small localStorage mirror of the metadata lets the "saved offline" badges render instantly.

const DB_NAME = "tantra_pdf_cache";
const DB_VERSION = 1;
const STORE = "pdfs";
const INDEX_KEY = "tantra_pdf_cache_index_v1";
const EVENT = "tantra-pdf-cache-changed";
// Google Drive API media download (CORS-enabled: echoes the requesting Origin in Access-Control-Allow-Origin).
// drive.usercontent.google.com answers curl with CORS "*" but returns 403 without CORS headers to real browser
// cross-site fetches (Sec-Fetch-Site: cross-site), so the Drive API is used instead.
// This browser key is restricted to the Drive API and to this site's referrers. File ids come from Firestore at runtime.
const DRIVE_API = "https://www.googleapis.com/drive/v3/files/";
const DRIVE_API_KEY = "AIzaSyCDiWSFo6r1YgYpA_9R9LO23-Kyv4Mo0f8";

/* ---------------- metadata index (localStorage) ---------------- */
function readIndex() {
  try { return JSON.parse(localStorage.getItem(INDEX_KEY) || "{}") || {}; } catch { return {}; }
}
function writeIndex(idx) {
  try { localStorage.setItem(INDEX_KEY, JSON.stringify(idx)); } catch { /* storage unavailable */ }
  try { window.dispatchEvent(new CustomEvent(EVENT)); } catch { /* ignore */ }
}
export function getIndex() { return readIndex(); }
export function onCacheChange(fn) {
  const h = () => fn(readIndex());
  window.addEventListener(EVENT, h);
  window.addEventListener("storage", h);
  return () => { window.removeEventListener(EVENT, h); window.removeEventListener("storage", h); };
}
export function bookDriveId(b) {
  if (b.driveFileId) return b.driveFileId;
  const m = (b.driveShortLink || "").match(/(?:\/d\/|[?&]id=)([\w-]{20,})/);
  return m ? m[1] : "";
}
/** True when the metadata index says this exact Drive file is saved on this device. */
export function isCachedMeta(index, b) {
  const e = index && index[b.id];
  return !!e && (!b.driveFileId || !e.driveFileId || e.driveFileId === b.driveFileId);
}

/* ---------------- IndexedDB ---------------- */
let dbPromise = null;
function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") return reject(new Error("IndexedDB unavailable"));
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: "id" });
    };
    req.onsuccess = () => { req.result.onversionchange = () => req.result.close(); resolve(req.result); };
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error("IndexedDB blocked"));
  }).catch((e) => { dbPromise = null; throw e; });
  return dbPromise;
}
function tx(db, mode, fn) {
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    let result;
    const req = fn(t.objectStore(STORE));
    if (req) req.onsuccess = () => { result = req.result; };
    t.oncomplete = () => resolve(result);
    t.onerror = () => reject(t.error || (req && req.error));
    t.onabort = () => reject(t.error || new Error("IndexedDB transaction aborted"));
  });
}

/** Returns the cached record { id, driveFileId, title, sizeBytes, savedAt, blob } or null. */
export async function getCached(b) {
  try {
    const db = await openDB();
    const rec = await tx(db, "readonly", (s) => s.get(b.id));
    if (!rec || !rec.blob) return null;
    const fid = bookDriveId(b);
    if (fid && rec.driveFileId && rec.driveFileId !== fid) { // stale: the Drive PDF was replaced
      await removeCached(b.id).catch(() => {});
      return null;
    }
    return rec;
  } catch { return null; }
}

/** Stores a PDF Blob. Returns { ok, quota } — never throws. */
export async function putCached(b, blob, source = "drive") {
  const rec = {
    id: b.id, driveFileId: bookDriveId(b), title: b.englishTitle || b.teluguTitle || "",
    sizeBytes: blob.size, savedAt: Date.now(), source, blob: blob.type === "application/pdf" ? blob : new Blob([blob], { type: "application/pdf" }),
  };
  try {
    const db = await openDB();
    await tx(db, "readwrite", (s) => s.put(rec));
    const idx = readIndex();
    idx[b.id] = { driveFileId: rec.driveFileId, sizeBytes: rec.sizeBytes, savedAt: rec.savedAt, source };
    writeIndex(idx);
    requestPersist();
    return { ok: true };
  } catch (e) {
    const quota = !!e && (e.name === "QuotaExceededError" || /quota/i.test(e.message || ""));
    return { ok: false, quota, error: e };
  }
}

export async function removeCached(id) {
  try { const db = await openDB(); await tx(db, "readwrite", (s) => s.delete(id)); } catch { /* ignore */ }
  const idx = readIndex();
  if (idx[id]) { delete idx[id]; writeIndex(idx); }
  dropObjectUrl(id);
}
export async function clearCache() {
  try { const db = await openDB(); await tx(db, "readwrite", (s) => s.clear()); } catch { /* ignore */ }
  writeIndex({});
  for (const id of [...objectUrls.keys()]) dropObjectUrl(id);
}

/** Reconcile the localStorage mirror with IndexedDB (e.g. after the browser evicted data, or storage cleared). */
export async function syncIndex() {
  try {
    const db = await openDB();
    const keys = await tx(db, "readonly", (s) => s.getAllKeys());
    const idx = readIndex();
    const next = {};
    for (const k of keys) {
      if (idx[k]) { next[k] = idx[k]; continue; }
      const rec = await tx(db, "readonly", (s) => s.get(k)); // only for entries missing from the mirror
      if (rec) next[k] = { driveFileId: rec.driveFileId, sizeBytes: rec.sizeBytes, savedAt: rec.savedAt, source: rec.source };
    }
    if (JSON.stringify(next) !== JSON.stringify(idx)) writeIndex(next);
    return next;
  } catch { return readIndex(); }
}

let persistAsked = false;
function requestPersist() {
  if (persistAsked) return;
  persistAsked = true;
  try { navigator.storage?.persist?.().catch(() => {}); } catch { /* ignore */ }
}
export async function storageEstimate() {
  try { return (await navigator.storage?.estimate?.()) || null; } catch { return null; }
}

/* ---------------- download ---------------- */
export function driveDownloadUrl(fileId) {
  return DRIVE_API + encodeURIComponent(fileId) + "?alt=media&key=" + DRIVE_API_KEY;
}

async function looksLikePdf(blob) {
  try {
    const head = new Uint8Array(await blob.slice(0, 1024).arrayBuffer());
    const sig = [0x25, 0x50, 0x44, 0x46, 0x2d]; // %PDF-
    for (let i = 0; i + 5 <= head.length; i++) if (sig.every((c, j) => head[i + j] === c)) return true;
    return false;
  } catch { return false; }
}
export async function validatePdfFile(file) {
  if (!file) return false;
  return looksLikePdf(file);
}

/**
 * Downloads a book's PDF once, reporting progress ({ loaded, total, pct }).
 * Resolves to a PDF Blob; rejects on HTTP error, non-PDF response or network failure.
 */
export async function fetchPdf(b, onProgress, signal) {
  const fid = bookDriveId(b);
  if (!fid) throw new Error("no-drive-id");
  const res = await fetch(driveDownloadUrl(fid), { mode: "cors", credentials: "omit", redirect: "follow", signal });
  if (!res.ok) throw new Error("http-" + res.status);
  const total = Number(res.headers.get("content-length")) || (Number(b.sizeMB) ? Math.round(Number(b.sizeMB) * 1048576) : 0);
  let blob;
  if (res.body && typeof res.body.getReader === "function") {
    const reader = res.body.getReader();
    const chunks = [];
    let loaded = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      loaded += value.byteLength;
      onProgress && onProgress({ loaded, total, pct: total ? Math.min(99, Math.round((loaded / total) * 100)) : null });
    }
    blob = new Blob(chunks, { type: "application/pdf" });
  } else {
    blob = new Blob([await res.blob()], { type: "application/pdf" });
  }
  if (!(await looksLikePdf(blob))) throw new Error("not-pdf");
  onProgress && onProgress({ loaded: blob.size, total: blob.size, pct: 100 });
  return blob;
}

/* ---------------- blob object URLs (kept for the session) ---------------- */
const objectUrls = new Map(); // id -> { url, blob }
export function objectUrlFor(id, blob) {
  const cur = objectUrls.get(id);
  if (cur && cur.blob === blob) return cur.url;
  if (cur) URL.revokeObjectURL(cur.url);
  const pdfBlob = blob.type === "application/pdf" ? blob : new Blob([blob], { type: "application/pdf" });
  const url = URL.createObjectURL(pdfBlob);
  objectUrls.set(id, { url, blob });
  return url;
}
function dropObjectUrl(id) {
  const cur = objectUrls.get(id);
  if (cur) { setTimeout(() => URL.revokeObjectURL(cur.url), 60000); objectUrls.delete(id); }
}

/* ---------------- popup-safe tab handling ---------------- */
/** Must be called synchronously inside the click handler (before any await) so mobile Safari/Chrome allow it. */
export function openPlaceholderTab(title, msg) {
  let tab = null;
  try { tab = window.open("", "_blank"); } catch { tab = null; }
  if (tab) {
    try {
      tab.opener = null;
      const d = tab.document;
      d.open();
      d.write('<!doctype html><html lang="te"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' +
        escapeHtml(title || "PDF") + '</title><style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#fbf6ec;color:#6b1d2a;font-family:system-ui,"Noto Sans Telugu",sans-serif;text-align:center}' +
        '.om{font-size:48px;animation:s 1.4s linear infinite}@keyframes s{to{transform:rotate(360deg)}}p{font-size:17px;margin:.6rem 0}</style></head>' +
        '<body><div><div class="om">ॐ</div><p id="tt-msg">' + escapeHtml(msg || "…") + '</p></div></body></html>');
      d.close();
    } catch { /* ignore */ }
  }
  return tab;
}
export function setTabMessage(tab, msg) {
  try { const el = tab && !tab.closed && tab.document.getElementById("tt-msg"); if (el) el.textContent = msg; } catch { /* ignore */ }
}
export function navigateTab(tab, url) {
  try { if (tab && !tab.closed) { tab.location.replace(url); return true; } } catch { /* ignore */ }
  return false;
}
export function closeTab(tab) { try { if (tab && !tab.closed) tab.close(); } catch { /* ignore */ } }
function escapeHtml(s) { return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }

export function fmtBytes(n) {
  n = Number(n) || 0;
  if (n >= 1048576) return (n / 1048576).toFixed(1) + " MB";
  if (n >= 1024) return Math.round(n / 1024) + " KB";
  return n + " B";
}
