import React, { useEffect, useMemo, useRef, useState } from "react";
import { listBooks, CATEGORIES, friendlyError, readLocalFavorites, writeLocalFavorites, saveFavorites, fetchFavorites } from "./lib.js";
import { useLang } from "./i18n.jsx";
import {
  getIndex, onCacheChange, syncIndex, isCachedMeta, getCached, putCached, removeCached, clearCache,
  fetchPdf, validatePdfFile, objectUrlFor, openPlaceholderTab, setTabMessage, navigateTab, fmtBytes,
} from "./pdfCache.js";

const norm = (s) => (s || "").toString().toLowerCase().normalize("NFC");

// Author labels are stored in Telugu; show an English equivalent when the UI is English.
const AUTHOR_LABELS_EN = {
  "రచయిత": "Author", "రచయితలు": "Authors", "సంపాదకులు": "Editors", "సంపాదకుడు": "Editor", "సంప్రదాయం": "Tradition",
  "వ్యాఖ్యాత": "Commentator", "సంకలనం": "Compilation", "వ్యాఖ్య / సంపాదకులు": "Commentary / Editors",
  "సంపాదకుడు, వ్యాఖ్యాత": "Editor & Commentator", "ప్రచురణ": "Published by", "హిందీ టీకా": "Hindi commentary",
};

/* ---------------- view preference (List is the default) ---------------- */
const VIEW_KEY = "tantra_catalog_view";
const VIEWS = ["list", "tiles", "detail"];
function readView() {
  try { const v = localStorage.getItem(VIEW_KEY); return VIEWS.includes(v) ? v : "list"; } catch { return "list"; }
}
function saveView(v) { try { localStorage.setItem(VIEW_KEY, v); } catch { /* storage unavailable */ } }

function useBookText(b) {
  const { lang, t } = useLang();
  const en = lang === "en";
  const desc = en ? (b.descriptionEn || b.description) : b.description;
  const authorName = en ? (b.authorEn || b.authorTe || b.author) : (b.authorTe || b.author);
  const authorLabel = b.authorLabel ? (en ? (AUTHOR_LABELS_EN[b.authorLabel.trim()] || b.authorLabel) : b.authorLabel) : t("author");
  const catLabel = t("cat_" + b.category) === "cat_" + b.category ? (CATEGORIES[b.category] || b.categoryLabel) : t("cat_" + b.category);
  return { t, desc, authorName, authorLabel, catLabel };
}

const Chevron = ({ up }) => (
  <svg className={"chev-ico" + (up ? " up" : "")} viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
    <path d="M6 9.5l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const VIEW_ICONS = {
  list: <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M8.5 6.5h12M8.5 12h12M8.5 17.5h12" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /><circle cx="4.2" cy="6.5" r="1.6" fill="currentColor" /><circle cx="4.2" cy="12" r="1.6" fill="currentColor" /><circle cx="4.2" cy="17.5" r="1.6" fill="currentColor" /></svg>,
  tiles: <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><rect x="3.5" y="3.5" width="7" height="7" rx="1.6" fill="currentColor" /><rect x="13.5" y="3.5" width="7" height="7" rx="1.6" fill="currentColor" /><rect x="3.5" y="13.5" width="7" height="7" rx="1.6" fill="currentColor" /><rect x="13.5" y="13.5" width="7" height="7" rx="1.6" fill="currentColor" /></svg>,
  detail: <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><rect x="3.5" y="3.5" width="6.5" height="17" rx="1.4" fill="currentColor" /><path d="M13 6h7.5M13 10h7.5M13 14h7.5M13 18h5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg>,
};

const HEART_D = "M12 20.6s-7.6-4.6-9.7-9.2C.8 7.9 3 4.2 6.6 4.2c2.2 0 3.9 1.2 5.4 3.1 1.5-1.9 3.2-3.1 5.4-3.1 3.6 0 5.8 3.7 4.3 7.2-2.1 4.6-9.7 9.2-9.7 9.2z";
const HeartIcon = ({ filled, size = 22 }) => (
  <svg className="heart-ico" viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" focusable="false">
    <path d={HEART_D} fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth={filled ? 1.4 : 2} strokeLinejoin="round" />
  </svg>
);

/** Per-book heart toggle. Never opens the book/details (stops click + key propagation). */
function FavButton({ b, fav, onFav, variant = "cover" }) {
  const { t } = useLang();
  const label = fav ? t("favRemove") : t("favAdd");
  return (
    <button type="button" className={"fav-btn fav-" + variant + (fav ? " on" : "")} aria-pressed={!!fav}
      aria-label={label + ": " + b.teluguTitle} title={label}
      onClick={(e) => { e.preventDefault(); e.stopPropagation(); onFav(b); }}
      onKeyDown={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()}>
      <HeartIcon filled={fav} size={variant === "labeled" ? 20 : 22} />
      {variant === "labeled" && <span>{fav ? t("favSaved") : t("favAddShort")}</span>}
    </button>
  );
}

function ViewSwitch({ view, onChange }) {
  const { t } = useLang();
  return (
    <div className="view-switch" role="radiogroup" aria-label={t("viewLabel")}>
      {VIEWS.map((v) => (
        <button key={v} type="button" role="radio" aria-checked={view === v} className={view === v ? "on" : ""}
          onClick={() => onChange(v)} title={t("view_" + v)}>
          {VIEW_ICONS[v]}<span>{t("view_" + v)}</span>
        </button>
      ))}
    </div>
  );
}

function TocList({ toc }) {
  const { t } = useLang();
  if (!toc.length) return <p className="toc-empty">{t("tocEmpty")}</p>;
  return (
    <ul className="toc">{toc.map((x, i) => {
      const sec = toc.length > 25 && /(ఖండం|ఉల్లాస|అధ్యాయంs*$|పరిచయ-ఖండం|నిర్దేశః)/.test(x) && !/^\d+\.\s/.test(x);
      return <li key={i} className={sec ? "toc-sec" : undefined}>{x}</li>;
    })}</ul>
  );
}

/** Offline badge, download progress, Read PDF / Mirror, attach / Drive links — shared by every view. */
function BookActions({ b, cached, cacheInfo, busy, onOpen, onRemove, onAttach, big }) {
  const { t } = useLang();
  const fileRef = useRef(null);
  const downloading = busy && busy.phase === "download";
  const label = downloading
    ? (busy.pct != null ? t("downloadingPct", { p: busy.pct }) : t("downloadingMb", { s: fmtBytes(busy.loaded) }))
    : busy ? t("opening") : cached ? t("openOffline") : t("openBook");
  return (
    <>
      {cached && (
        <div className="saved-row">
          <span className="saved-badge">
            ✓ {t("savedOffline", { s: fmtBytes(cacheInfo?.sizeBytes) })}{cacheInfo?.source === "local" ? " · " + t("localFile") : ""}
          </span>
          <button type="button" className="icon-btn" onClick={() => onRemove(b)} disabled={!!busy}
            title={t("removeOffline")} aria-label={t("removeOffline")}>🗑 <span className="rm-txt">{t("removeOffline")}</span></button>
        </div>
      )}
      {downloading && (
        <div className="dl-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={busy.pct ?? undefined}>
          <div style={{ width: (busy.pct ?? 15) + "%" }} className={busy.pct == null ? "indet" : ""} />
        </div>
      )}
      <div className={"open-row" + (big ? " big" : "")}>
        <button type="button" className={"btn btn-open" + (cached ? " offline" : "")} disabled={!!busy}
          onClick={() => onOpen(b)}>{label}</button>
        {b.mirrorLink ? <a className="btn btn-mirror" href={b.mirrorLink} target="_blank" rel="noopener noreferrer">{t("mirror")}</a> : null}
      </div>
      <div className="cache-row">
        {!cached && (
          <button type="button" className="link-mini" onClick={() => fileRef.current && fileRef.current.click()} disabled={!!busy}>
            {t("attachLocal")}</button>
        )}
        {b.driveShortLink && (
          <a className="link-mini drive-mini" href={b.driveShortLink} target="_blank" rel="noopener noreferrer">{t("drive")}</a>
        )}
        <input ref={fileRef} type="file" accept="application/pdf,.pdf" hidden
          onChange={(e) => { const f = e.target.files && e.target.files[0]; e.target.value = ""; if (f) onAttach(b, f); }} />
      </div>
    </>
  );
}

/* ---------------- Detail view: the rich card ---------------- */
function BookCard({ b, cached, cacheInfo, busy, onOpen, onRemove, onAttach, fav, onFav }) {
  const { t, desc, authorName, authorLabel, catLabel } = useBookText(b);
  const [open, setOpen] = useState(false);
  const toc = b.contents || [];
  const toggle = () => setOpen((o) => !o);
  return (
    <article className={"card" + (open ? " open" : "") + (cached ? " is-cached" : "")}>
      <div className="cover" onClick={toggle}>
        <img src={b.thumbnail} alt={b.englishTitle} loading="lazy" decoding="async" width="280" height="396" />
        <span className="badge">{catLabel}</span>
        {cached && <span className="badge-offline">✓ {t("offlineShort")}</span>}
        <FavButton b={b} fav={fav} onFav={onFav} />
      </div>
      <div className="card-body">
        <h3 className="te-title" onClick={toggle}>{b.teluguTitle}</h3>
        <p className="en-title">{b.englishTitle}</p>
        {authorName && <p className="author"><span>{authorLabel}:</span> {authorName}</p>}
        <p className={"desc" + (open ? "" : " clamp")}>{desc}</p>
        <div className="meta"><span>📖 {b.pages} {t("pagesUnit")}</span><span>{b.sizeMB ? b.sizeMB + " MB" : b.size} · PDF</span></div>
        <button className="toc-toggle" aria-expanded={open} onClick={toggle}
          aria-label={t("contents") + (toc.length ? " (" + toc.length + ")" : "")}>
          <span className="tg-label">{t("contents")} {toc.length ? "(" + toc.length + ")" : ""}</span>
          <Chevron up={open} />
        </button>
        <div className="toc-panel" hidden={!open}><TocList toc={toc} /></div>
        <BookActions b={b} cached={cached} cacheInfo={cacheInfo} busy={busy} onOpen={onOpen} onRemove={onRemove} onAttach={onAttach} />
      </div>
    </article>
  );
}

/* ---------------- List view: compact row that expands inline ---------------- */
function ListRow({ b, open, onToggle, cached, cacheInfo, busy, onOpen, onRemove, onAttach, fav, onFav }) {
  const { t, desc, authorName, authorLabel, catLabel } = useBookText(b);
  const toc = b.contents || [];
  const panelId = "lr-" + b.id;
  return (
    <article className={"lrow" + (open ? " open" : "") + (cached ? " is-cached" : "")}>
      <div className="lrow-top">
      <button type="button" className="lrow-head" aria-expanded={open} aria-controls={panelId} onClick={onToggle}
        aria-label={(open ? t("collapseDetails") : t("expandDetails")) + ": " + b.teluguTitle}>
        <span className="lrow-icon">
          <img src={b.thumbnail} alt="" loading="lazy" decoding="async" width="44" height="62" />
          {cached && <span className="lrow-cached" title={t("offlineShort")}>✓</span>}
        </span>
        <span className="lrow-text">
          <span className="lrow-title">{b.teluguTitle}</span>
          {authorName && <span className="lrow-author"><span>{authorLabel}:</span> {authorName}</span>}
        </span>
        <span className="lrow-exp" aria-hidden="true">
          <span className="tg-label">{open ? t("hideDetails") : t("showDetails")}</span>
          <Chevron up={open} />
        </span>
      </button>
      <FavButton b={b} fav={fav} onFav={onFav} variant="row" />
      </div>
      {open && (
        <div className="lrow-panel" id={panelId}>
          <div className="lrow-cover">
            <img src={b.thumbnail} alt={b.englishTitle} loading="lazy" decoding="async" width="200" height="283" />
          </div>
          <div className="lrow-detail">
            <p className="en-title">{b.englishTitle}</p>
            <div className="chip-row"><span className="chip">{catLabel}</span><span>📖 {b.pages} {t("pagesUnit")}</span><span>{b.sizeMB ? b.sizeMB + " MB" : b.size} · PDF</span></div>
            <p className="desc">{desc}</p>
            <BookActions b={b} cached={cached} cacheInfo={cacheInfo} busy={busy} onOpen={onOpen} onRemove={onRemove} onAttach={onAttach} />
            <h4 className="toc-head">{t("contents")} {toc.length ? "(" + toc.length + ")" : ""}</h4>
            <div className="toc-panel"><TocList toc={toc} /></div>
          </div>
        </div>
      )}
    </article>
  );
}

/* ---------------- Tiles view: cover + title + author + short description ---------------- */
function Tile({ b, cached, onOpenDetail, fav, onFav }) {
  const { t, desc, authorName, authorLabel, catLabel } = useBookText(b);
  return (
    <div className={"tile" + (cached ? " is-cached" : "") + (fav ? " is-fav" : "")}>
    <button type="button" className="tile-main" onClick={() => onOpenDetail(b)}
      aria-label={b.teluguTitle + " — " + t("viewDetails")}>
      <span className="tile-cover">
        <img src={b.thumbnail} alt="" loading="lazy" decoding="async" width="280" height="396" />
        <span className="badge">{catLabel}</span>
        {cached && <span className="badge-offline">✓ {t("offlineShort")}</span>}
      </span>
      <span className="tile-body">
        <span className="tile-title">{b.teluguTitle}</span>
        {authorName && <span className="tile-author"><span>{authorLabel}:</span> {authorName}</span>}
        <span className="desc clamp tile-desc">{desc}</span>
      </span>
    </button>
    <FavButton b={b} fav={fav} onFav={onFav} />
    </div>
  );
}

/* ---------------- Full detail overlay opened from a Tile ---------------- */
function BookDetailOverlay({ b, cached, cacheInfo, busy, onOpen, onRemove, onAttach, onClose, fav, onFav }) {
  const { t, desc, authorName, authorLabel, catLabel } = useBookText(b);
  const toc = b.contents || [];
  const closeRef = useRef(null);
  useEffect(() => {
    const k = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    const prev = document.activeElement;
    closeRef.current && closeRef.current.focus({ preventScroll: true });
    return () => { window.removeEventListener("keydown", k); if (prev && prev.focus) prev.focus({ preventScroll: true }); };
  }, [onClose]);
  return (
    <div className="bd-overlay" role="dialog" aria-modal="true" aria-labelledby={"bd-title-" + b.id}>
      <div className="bd-bar">
        <button type="button" className="bd-back" onClick={onClose} aria-label={t("back")}><span aria-hidden="true">←</span> <span className="bd-back-txt">{t("back")}</span></button>
        <b className="bd-bar-title">{b.teluguTitle}</b>
        <button type="button" ref={closeRef} className="bd-close" onClick={onClose} aria-label={t("close")}>✕</button>
      </div>
      <div className="bd-scroll">
        <article className={"bd-sheet" + (cached ? " is-cached" : "")}>
          <div className="bd-top">
            <div className="bd-cover">
              <img src={b.thumbnail} alt={b.englishTitle} decoding="async" width="320" height="452" />
              {cached && <span className="badge-offline">✓ {t("offlineShort")}</span>}
            </div>
            <div className="bd-info">
              <span className="chip">{catLabel}</span>
              <h2 id={"bd-title-" + b.id} className="bd-title">{b.teluguTitle}</h2>
              <p className="en-title">{b.englishTitle}</p>
              {authorName && <p className="author"><span>{authorLabel}:</span> {authorName}</p>}
              <div className="chip-row"><span>📖 {b.pages} {t("pagesUnit")}</span><span>{b.sizeMB ? b.sizeMB + " MB" : b.size} · PDF</span></div>
              <FavButton b={b} fav={fav} onFav={onFav} variant="labeled" />
              <BookActions big b={b} cached={cached} cacheInfo={cacheInfo} busy={busy} onOpen={onOpen} onRemove={onRemove} onAttach={onAttach} />
            </div>
          </div>
          <p className="desc bd-desc">{desc}</p>
          <h3 className="toc-head">{t("contents")} {toc.length ? "(" + toc.length + ")" : ""}</h3>
          <div className="toc-panel bd-toc"><TocList toc={toc} /></div>
        </article>
      </div>
    </div>
  );
}

function PdfFallback({ view, onClose }) {
  const { t } = useLang();
  useEffect(() => {
    const k = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="pdf-fallback" role="dialog" aria-modal="true" aria-label={view.title}>
      <div className="pf-bar">
        <b className="pf-title">{view.title}</b>
        <a className="btn btn-gold pf-open" href={view.url} target="_blank" rel="noopener">{t("openNewTab")}</a>
        <button type="button" className="btn btn-ghost-light" onClick={onClose} aria-label={t("close")}>✕</button>
      </div>
      {view.note && <p className="pf-note">{view.note}</p>}
      <iframe className="pf-frame" src={view.url} title={view.title} />
    </div>
  );
}

export default function Catalog({ reloadKey, profile }) {
  const { t } = useLang();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("all");
  const [sort, setSort] = useState("default");
  const [view, setView] = useState(readView);
  const [expanded, setExpanded] = useState({});
  const [detailId, setDetailId] = useState(null);
  const [books, setBooks] = useState(null);
  const [err, setErr] = useState("");
  const [index, setIndex] = useState(() => getIndex());
  const [busy, setBusy] = useState({});
  const [toast, setToast] = useState(null);
  const [viewer, setViewer] = useState(null);
  const busyRef = useRef({});
  const detailPushed = useRef(false);
  const scrollRef = useRef(0);

  /* ---- Favorites: optimistic local state + localStorage (per user email) + Firestore user_access/{email}.favorites ---- */
  const favEmail = (profile.email || "").toLowerCase();
  const [favs, setFavs] = useState(() => {
    const loc = readLocalFavorites(favEmail);
    if (loc && loc.pending) return loc.ids; // unsynced offline change wins until it is saved
    return Array.isArray(profile.favorites) ? profile.favorites.map(String) : (loc ? loc.ids : []);
  });
  const [favOnly, setFavOnly] = useState(false);
  const favsRef = useRef(favs);
  const favDirty = useRef(false);
  const favSaving = useRef(false);
  const favTimer = useRef(null);
  favsRef.current = favs;

  const flushFavs = async () => {
    if (favSaving.current || !favDirty.current || !favEmail) return;
    favSaving.current = true;
    const snapshot = favsRef.current;
    try {
      await saveFavorites(favEmail, snapshot);
      if (favsRef.current === snapshot) { favDirty.current = false; writeLocalFavorites(favEmail, snapshot, false); }
    } catch { /* offline or denied: keep pending locally; retried on next toggle / when back online */ }
    finally {
      favSaving.current = false;
      if (favDirty.current && favsRef.current !== snapshot) flushFavs();
    }
  };
  const toggleFav = (b) => {
    const cur = favsRef.current;
    const on = cur.includes(b.id);
    const next = on ? cur.filter((x) => x !== b.id) : [...cur, b.id].slice(-500);
    favsRef.current = next;
    setFavs(next);
    writeLocalFavorites(favEmail, next, true);
    favDirty.current = true;
    clearTimeout(favTimer.current);
    favTimer.current = setTimeout(flushFavs, 350); // coalesce rapid taps into one write
  };
  useEffect(() => {
    const loc = readLocalFavorites(favEmail);
    if (loc && loc.pending) { favDirty.current = true; flushFavs(); }
    const onOnline = () => { if (favDirty.current) flushFavs(); };
    // Cross-device sync: pick up favorites changed on another device when this tab becomes visible again.
    const onVis = () => {
      if (document.visibilityState !== "visible" || !favEmail) return;
      if (favDirty.current) { flushFavs(); return; }
      fetchFavorites(favEmail).then((ids) => {
        if (!ids || favDirty.current) return;
        if (ids.join("|") !== favsRef.current.join("|")) { favsRef.current = ids; setFavs(ids); writeLocalFavorites(favEmail, ids, false); }
      }).catch(() => {});
    };
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onVis);
      clearTimeout(favTimer.current);
      if (favDirty.current) flushFavs();
    };
  }, [favEmail]);

  useEffect(() => { setErr(""); listBooks({ profile }).then(setBooks).catch((e) => setErr(friendlyError(e))); }, [reloadKey, profile.role, (profile.allowedBooks || []).join(",")]);
  useEffect(() => { const off = onCacheChange(setIndex); syncIndex().then(setIndex); return off; }, []);
  useEffect(() => {
    if (!toast) return;
    const tm = setTimeout(() => setToast(null), toast.sticky ? 12000 : 6000);
    return () => clearTimeout(tm);
  }, [toast]);

  // Browser Back closes the tile detail overlay instead of leaving the app.
  useEffect(() => {
    const onPop = () => { if (detailPushed.current) { detailPushed.current = false; setDetailId(null); } };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  // Lock background scroll while the overlay is open; restore the exact scroll position on close.
  useEffect(() => {
    if (!detailId) return;
    const y = scrollRef.current;
    const body = document.body;
    const prev = { position: body.style.position, top: body.style.top, width: body.style.width, overflow: body.style.overflow };
    body.style.position = "fixed"; body.style.top = -y + "px"; body.style.width = "100%"; body.style.overflow = "hidden";
    return () => {
      Object.assign(body.style, prev);
      window.scrollTo(0, y);
    };
  }, [detailId]);

  const changeView = (v) => { setView(v); saveView(v); };

  const openDetail = (b) => {
    scrollRef.current = window.scrollY;
    try { history.pushState({ ...(history.state || {}), tantraBook: b.id }, ""); detailPushed.current = true; } catch { detailPushed.current = false; }
    setDetailId(b.id);
  };
  const closeDetail = () => {
    if (detailPushed.current) history.back(); // popstate closes it
    else setDetailId(null);
  };

  const setBusyFor = (id, v) => {
    if (v) busyRef.current[id] = v; else delete busyRef.current[id];
    setBusy({ ...busyRef.current });
  };

  /** Show a PDF blob: into the pre-opened tab, or in the in-app viewer if the popup was blocked. */
  const showBlob = (b, blob, tab) => {
    const url = objectUrlFor(b.id, blob);
    if (navigateTab(tab, url)) return;
    setViewer({ url, title: b.teluguTitle || b.englishTitle, note: t("popupBlocked") });
  };

  const onOpen = async (b) => {
    if (busyRef.current[b.id]) return;
    // iOS Safari / Chrome block window.open() after an await, so open the tab synchronously in the click.
    const tab = openPlaceholderTab(b.teluguTitle || b.englishTitle, t("tabOpening"));
    setBusyFor(b.id, { phase: "open" });
    try {
      const rec = await getCached(b);
      if (rec) { showBlob(b, rec.blob, tab); return; }
      setBusyFor(b.id, { phase: "download", loaded: 0, pct: null });
      setTabMessage(tab, t("tabDownloading"));
      let last = 0;
      const blob = await fetchPdf(b, (p) => {
        const now = Date.now();
        if (now - last < 120 && p.pct !== 100) return;
        last = now;
        setBusyFor(b.id, { phase: "download", ...p });
        setTabMessage(tab, p.pct != null ? t("downloadingPct", { p: p.pct }) : t("downloadingMb", { s: fmtBytes(p.loaded) }));
      });
      const saved = await putCached(b, blob, "drive");
      if (!saved.ok) setToast({ text: t(saved.quota ? "quotaFull" : "saveFailed"), sticky: true });
      showBlob(b, blob, tab);
    } catch (ex) {
      // Graceful fallback: open the normal Drive link in the tab we already opened.
      if (!navigateTab(tab, b.driveShortLink)) window.open(b.driveShortLink, "_blank", "noopener");
      setToast({ text: t(typeof navigator !== "undefined" && navigator.onLine === false ? "offlineNotSaved" : "fallbackDrive") });
    } finally {
      setBusyFor(b.id, null);
    }
  };

  const onAttach = async (b, file) => {
    if (!(await validatePdfFile(file))) { setToast({ text: t("notPdf") }); return; }
    const blob = new Blob([file], { type: "application/pdf" });
    const saved = await putCached(b, blob, "local");
    setToast(saved.ok
      ? { text: t("attachedOk", { s: fmtBytes(blob.size) }) }
      : { text: t(saved.quota ? "quotaFull" : "saveFailed"), sticky: true });
  };

  const onRemove = async (b) => {
    if (!window.confirm(t("removeConfirm"))) return;
    await removeCached(b.id);
  };

  const onClear = async () => {
    if (!window.confirm(t("clearConfirm"))) return;
    await clearCache();
    setToast({ text: t("cleared") });
  };

  const list = books || [];
  const favSet = useMemo(() => new Set(favs), [favs]);
  const favCount = useMemo(() => list.filter((b) => favSet.has(b.id)).length, [list, favSet]);
  const counts = useMemo(() => list.reduce((m, b) => ((m[b.category] = (m[b.category] || 0) + 1), m), {}), [list]);
  const totalPages = useMemo(() => list.reduce((s, b) => s + (Number(b.pages) || 0), 0), [list]);
  const cachedBooks = useMemo(() => list.filter((b) => isCachedMeta(index, b)), [list, index]);
  const cachedBytes = useMemo(() => cachedBooks.reduce((s, b) => s + (Number(index[b.id]?.sizeBytes) || 0), 0), [cachedBooks, index]);
  const shown = useMemo(() => {
    const nq = norm(q.trim());
    let r = list.filter((b) => (cat === "all" || b.category === cat) &&
      (!nq || [b.teluguTitle, b.englishTitle, b.description, b.descriptionEn, CATEGORIES[b.category], b.authorTe, b.authorEn, b.author, ...(b.contents || [])].some((f) => norm(f).includes(nq))));
    if (sort === "title") r = [...r].sort((a, b) => a.teluguTitle.localeCompare(b.teluguTitle, "te"));
    if (sort === "pages") r = [...r].sort((a, b) => b.pages - a.pages);
    if (favOnly) r = r.filter((b) => favSet.has(b.id));
    return r;
  }, [list, q, cat, sort, favOnly, favs]);
  const detailBook = detailId ? list.find((b) => b.id === detailId) : null;

  if (err) return <main className="catalog"><p className="err" role="alert">{t("catalogError")}: {err}</p></main>;
  if (!books) return (
    <main className="catalog"><div className="loading"><div className="om spin">ॐ</div><p>{t("loadingLibrary")}</p></div>
      <div className="grid">{Array.from({ length: 8 }, (_, i) => <div key={i} className="card skeleton"><div className="cover" /><div className="card-body"><span /><span /><span /></div></div>)}</div></main>
  );
  const common = (b) => ({ b, cached: isCachedMeta(index, b), cacheInfo: index[b.id], busy: busy[b.id], onOpen, onRemove, onAttach, fav: favSet.has(b.id), onFav: toggleFav });
  return (
    <main className={"catalog view-" + view}>
      <section className="hero">
        <div className="divider"><span>ॐ</span></div>
        <h2>{t("library")}</h2>
        <p className="stats"><b>{list.length}</b> {t("statBooks")} · <b>{totalPages.toLocaleString("en-US")}</b> {t("statPages")} · {Object.keys(CATEGORIES).length} {t("statCats")}</p>
      </section>
      <section className="study-path" aria-label={t("studyPath")}>
        <p className="study-note"><b>{t("studyPath")}</b> · {t("studyNote")}</p>
        <div className="study-chips">
          {[["kaula", "pathStart", "🪷"], ["yoga", "pathPuja", "🪔"], ["all", "pathAll", "📚"]].filter(([k]) => k === "all" || counts[k]).map(([k, key, ico]) => (
            <button key={k} type="button" className={"study-chip" + (cat === k ? " on" : "")} aria-pressed={cat === k}
              onClick={() => { setCat(k); if (k === "all") { setQ(""); setFavOnly(false); } }}>
              <span aria-hidden="true">{ico}</span> {t(key)}
            </button>
          ))}
        </div>
      </section>
      <div className="toolbar">
        <input className="search" type="search" value={q} onChange={(e) => setQ(e.target.value)}
          placeholder={t("searchPh")} aria-label={t("searchPh")} />
        <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort">
          <option value="default">{t("sortDefault")}</option>
          <option value="title">{t("sortTitle")}</option>
          <option value="pages">{t("sortPages")}</option>
        </select>
        <button type="button" className={"fav-filter" + (favOnly ? " on" : "")} aria-pressed={favOnly}
          onClick={() => setFavOnly((v) => !v)} title={favOnly ? t("favFilterOff") : t("favFilterOn")}
          aria-label={(favOnly ? t("favFilterOff") : t("favFilterOn")) + " (" + favCount + ")"}>
          <HeartIcon filled={favOnly || favCount > 0} size={20} />
          <span className="fav-filter-label">{t("favorites")}</span>
          <span className="fav-count">{favCount}</span>
        </button>
        <ViewSwitch view={view} onChange={changeView} />
      </div>
      <div className="pills" role="tablist">
        <button className={cat === "all" ? "on" : ""} onClick={() => setCat("all")}>{t("all")} <span>{list.length}</span></button>
        {Object.keys(CATEGORIES).filter((k) => counts[k]).map((k) => (
          <button key={k} className={cat === k ? "on" : ""} onClick={() => setCat(k)}>{t("cat_" + k)} <span>{counts[k] || 0}</span></button>
        ))}
      </div>
      {cachedBooks.length > 0 && (
        <div className="offline-pill" role="status">
          <span>⚡ {t("offlinePill", { n: cachedBooks.length, books: t(cachedBooks.length === 1 ? "book1" : "bookN"), s: fmtBytes(cachedBytes) })} <small>· {t("offlinePillSub")}</small></span>
          <button type="button" className="link-mini" onClick={onClear}>{t("clearCache")}</button>
        </div>
      )}
      {profile.role === "tantric_sishya" && <p className="sishya-note">{t("sishyaNote")}</p>}
      <p className="result-count">{t("showing", { n: shown.length })}</p>
      {view === "list" && (
        <div className="list-view">{shown.map((b) => (
          <ListRow key={b.id} {...common(b)} open={!!expanded[b.id]}
            onToggle={() => setExpanded((m) => ({ ...m, [b.id]: !m[b.id] }))} />
        ))}</div>
      )}
      {view === "tiles" && (
        <div className="tiles">{shown.map((b) => (
          <Tile key={b.id} b={b} cached={isCachedMeta(index, b)} onOpenDetail={openDetail} fav={favSet.has(b.id)} onFav={toggleFav} />
        ))}</div>
      )}
      {view === "detail" && (
        <div className="grid">{shown.map((b) => <BookCard key={b.id} {...common(b)} />)}</div>
      )}
      {!shown.length && (favOnly ? (
        <div className="empty fav-empty" role="status">
          <span className="fav-empty-ico"><HeartIcon filled={favCount > 0} size={44} /></span>
          <p>{favCount === 0 ? t("favEmpty") : t("favEmptyFiltered")}</p>
          <button type="button" className="btn btn-gold" onClick={() => { setFavOnly(false); if (favCount > 0) { setQ(""); setCat("all"); } }}>
            {t("favShowAll")}</button>
        </div>
      ) : <p className="empty">{t("noMatch")}</p>)}
      {toast && <div className="toast" role="status" onClick={() => setToast(null)}>{toast.text}</div>}
      {detailBook && view === "tiles" && (
        <BookDetailOverlay {...common(detailBook)} onClose={closeDetail} />
      )}
      {viewer && <PdfFallback view={viewer} onClose={() => setViewer(null)} />}
    </main>
  );
}
