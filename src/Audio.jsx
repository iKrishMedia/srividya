import React, { useEffect, useRef, useState } from "react";
import { collection, getDocs, query, orderBy } from "firebase/firestore";
import { db, friendlyError } from "./lib.js";
import { useLang } from "./i18n.jsx";

/* ---------------- Lightweight client-side routing (History API) ----------------
   "/" and "/books" -> Books tab, "/audio" -> Audio tab. Unknown paths fall back to Books. */
const ROUTE_EVENT = "tantra:route";

export function routeFromPath(pathname) {
  const p = (pathname || "/").replace(/\/+$/, "") || "/";
  if (p === "/audio") return "audio";
  if (p === "/articles" || p.startsWith("/articles/")) return "articles";
  return "books";
}

export function navigate(path, { replace = false } = {}) {
  try {
    if (replace) history.replaceState(history.state, "", path);
    else if (location.pathname !== path) history.pushState(null, "", path);
  } catch { /* ignore */ }
  window.dispatchEvent(new Event(ROUTE_EVENT));
}

export function useRoute() {
  const [route, setRoute] = useState(() => routeFromPath(window.location.pathname));
  useEffect(() => {
    const sync = () => setRoute(routeFromPath(window.location.pathname));
    window.addEventListener("popstate", sync);
    window.addEventListener(ROUTE_EVENT, sync);
    // "/" is the Books tab: normalise the address bar without adding a history entry
    if (window.location.pathname === "/" || window.location.pathname === "") {
      try { history.replaceState(history.state, "", "/books" + window.location.search + window.location.hash); } catch { /* ignore */ }
    }
    sync();
    return () => { window.removeEventListener("popstate", sync); window.removeEventListener(ROUTE_EVENT, sync); };
  }, []);
  return route;
}

const BookIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
    <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15.5H6.5A2.5 2.5 0 0 0 4 21V5.5z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
    <path d="M4 18.5A2.5 2.5 0 0 1 6.5 16H20M8 7.5h8M8 11h6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
  </svg>
);
const NoteIcon = ({ size = 20 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" focusable="false">
    <path d="M9 18V5.5l11-2V16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="6.5" cy="18" r="2.6" fill="currentColor" /><circle cx="17.5" cy="16" r="2.6" fill="currentColor" />
  </svg>
);

const ArticleIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
    <path d="M5 4.5A1.5 1.5 0 0 1 6.5 3h9.5L19 6v13.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19.5v-15z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
    <path d="M8.5 9h7M8.5 13h7M8.5 17h4.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
  </svg>
);

export function SectionTabs({ route, showArticles = false }) {
  const { t } = useLang();
  const tabs = [
    { id: "books", path: "/books", label: t("navBooks"), icon: <BookIcon /> },
    { id: "audio", path: "/audio", label: t("navAudio"), icon: <NoteIcon /> },
    ...(showArticles ? [{ id: "articles", path: "/articles", label: t("navArticles"), icon: <ArticleIcon /> }] : []),
  ];
  return (
    <nav className="section-tabs" aria-label={t("navLabel")}>
      <div className="section-tabs-inner" role="tablist">
        {tabs.map((tb) => (
          <a key={tb.id} href={tb.path} role="tab" aria-selected={route === tb.id} aria-current={route === tb.id ? "page" : undefined}
            className={"section-tab" + (route === tb.id ? " on" : "")}
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
              e.preventDefault();
              if (route !== tb.id) { navigate(tb.path); window.scrollTo(0, 0); }
            }}>
            {tb.icon}<span>{tb.label}</span>
          </a>
        ))}
      </div>
    </nav>
  );
}

/* ---------------- Audio tab ---------------- */
const fmt = (s) => {
  if (!isFinite(s) || s < 0) s = 0;
  const m = Math.floor(s / 60), r = Math.floor(s % 60);
  return m + ":" + String(r).padStart(2, "0");
};

const Chevron = ({ up }) => (
  <svg className={"chev-ico" + (up ? " up" : "")} viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
    <path d="M6 9.5l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);


const LoopIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
    <path d="M17 2.8l3.2 3.2L17 9.2" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M3.8 11.5V9.8A3.8 3.8 0 0 1 7.6 6h12.6" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M7 21.2l-3.2-3.2L7 14.8" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M20.2 12.5v1.7A3.8 3.8 0 0 1 16.4 18H3.8" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

function lyricsStanzas(text) {
  return (text || "").replace(/\r/g, "").split(/\n\s*\n/).map((s) => s.split("\n").map((l) => l.trim()).filter(Boolean)).filter((s) => s.length);
}

function TrackItem({ tr, index, current, playing, time, duration, onToggle, onSeek, looping, onLoop, expanded, onExpand, error }) {
  const { lang, t } = useLang();
  const en = lang === "en";
  const title = en ? (tr.titleEn || tr.titleTe) : (tr.titleTe || tr.titleEn);
  const alt = en ? tr.titleTe : tr.titleEn;
  const singer = en ? (tr.singerEn || tr.singerTe) : (tr.singerTe || tr.singerEn);
  const lyrics = en ? (tr.lyricsEn || tr.lyricsTe || tr.lyrics) : (tr.lyricsTe || tr.lyrics || tr.lyricsEn);
  const stanzas = lyricsStanzas(Array.isArray(lyrics) ? lyrics.join("\n\n") : lyrics);
  const isCur = current === tr.id;
  const isPlaying = isCur && playing;
  const dur = isCur && duration ? duration : (Number(tr.durationSec) || 0);
  const pos = isCur ? time : 0;
  const pct = dur ? Math.min(100, (pos / dur) * 100) : 0;
  const panelId = "lyrics-" + tr.id;
  return (
    <li className={"track" + (isPlaying ? " playing" : "") + (expanded ? " open" : "")}>
      <div className="track-head">
        <div className={"track-icon" + (tr.coverUrl ? " has-cover" : "") + (isPlaying ? " on" : "")} aria-hidden="true">
          {tr.coverUrl ? (
            <>
              <img src={tr.coverUrl} alt="" className="track-cover" loading="lazy" />
              {isPlaying && <span className="track-eq-badge"><span className="eq"><i /><i /><i /><i /></span></span>}
            </>
          ) : (
            isPlaying ? <span className="eq"><i /><i /><i /><i /></span> : <NoteIcon size={26} />
          )}
        </div>
        <div className="track-info">
          <h3 className="track-title">{title}</h3>
          {alt && alt !== title && <p className="track-alt">{alt}</p>}
          <p className="track-singer"><span>{t("singer")}:</span> {singer || t("singerUnknown")}</p>
        </div>
        <button type="button" className={"track-play" + (isPlaying ? " on" : "")} onClick={() => onToggle(tr)}
          aria-label={(isPlaying ? t("pause") : t("play")) + ": " + title} aria-pressed={isPlaying}>
          {isPlaying
            ? <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><rect x="6" y="5" width="4.2" height="14" rx="1.2" fill="currentColor" /><rect x="13.8" y="5" width="4.2" height="14" rx="1.2" fill="currentColor" /></svg>
            : <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M8 5.2v13.6c0 .8.9 1.3 1.6.9l10.4-6.8a1 1 0 0 0 0-1.8L9.6 4.3c-.7-.4-1.6.1-1.6.9z" fill="currentColor" /></svg>}
        </button>
      </div>
      <div className="track-controls">
        <span className="track-time">{fmt(pos)}</span>
        <input type="range" className="track-seek" min={0} max={dur || 0} step={0.1} value={Math.min(pos, dur || 0)}
          style={{ "--pct": pct + "%" }} aria-label={t("seek") + ": " + title}
          aria-valuetext={fmt(pos) + " / " + fmt(dur)} disabled={!dur}
          onChange={(e) => onSeek(tr, Number(e.target.value))} />
        <span className="track-time">{fmt(dur)}</span>
        <button type="button" className={"track-loop" + (looping ? " on" : "")} onClick={() => onLoop(tr.id)}
          aria-label={(looping ? t("loopOn") : t("loopOff")) + ": " + title}
          aria-pressed={looping} title={looping ? t("loopOn") : t("loopOff")}>
          <LoopIcon />
        </button>
      </div>
      {isCur && error && <p className="track-error" role="alert">{t("audioPlayError")}</p>}
      <button type="button" className="lyrics-toggle" aria-expanded={expanded} aria-controls={panelId} onClick={() => onExpand(tr.id)}>
        <span>📝 {expanded ? t("hideLyrics") : t("showLyrics")}</span>
        <Chevron up={expanded} />
      </button>
      <div className={"lyrics-wrap" + (expanded ? " open" : "")} id={panelId} aria-hidden={!expanded}>
        <div className="lyrics-inner">
          <div className="lyrics" lang="te">
            <h4 className="lyrics-head">{t("lyrics")}</h4>
            {stanzas.length ? stanzas.map((st, i) => (
              <p className="stanza" key={i}>{st.map((l, j) => <span className="lyric-line" key={j}>{l}</span>)}</p>
            )) : <p className="stanza">{t("lyricsNone")}</p>}
          </div>
        </div>
      </div>
    </li>
  );
}

export default function AudioTab() {
  const { t } = useLang();
  const [tracks, setTracks] = useState(null);
  const [err, setErr] = useState("");
  const [current, setCurrent] = useState(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playErr, setPlayErr] = useState(false);
  const [expanded, setExpanded] = useState({});
  const [loopMap, setLoopMap] = useState({});
  const audioRef = useRef(null);
  const currentRef = useRef(null);
  currentRef.current = current;

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const snap = await getDocs(query(collection(db, "audio"), orderBy("order")));
        const list = snap.docs.map((d) => ({ ...d.data(), id: d.id })).filter((x) => x.active !== false);
        if (alive) setTracks(list);
      } catch (e) {
        if (alive) { setErr(friendlyError(e) || t("audioError")); setTracks([]); }
      }
    })();
    return () => { alive = false; };
  }, []);

  // Stop playback when leaving the Audio tab.
  useEffect(() => () => { const a = audioRef.current; if (a) { a.pause(); a.removeAttribute("src"); } }, []);

  const toggle = (tr) => {
    const a = audioRef.current;
    if (!a || !tr.audioUrl) return;
    setPlayErr(false);
    if (currentRef.current === tr.id) {
      if (a.paused) a.play().catch(() => setPlayErr(true)); else a.pause();
      return;
    }
    a.pause();
    a.src = tr.audioUrl; // only one track at a time: the single <audio> element is reused
    setCurrent(tr.id); setTime(0); setDuration(Number(tr.durationSec) || 0);
    a.load();
    a.play().catch(() => setPlayErr(true));
    if ("mediaSession" in navigator) {
      try {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: tr.titleTe || tr.titleEn || "",
          artist: tr.singerTe || tr.singerEn || "",
          artwork: tr.coverUrl ? [{ src: new URL(tr.coverUrl, window.location.origin).href, sizes: "512x512", type: "image/jpeg" }] : [],
        });
      } catch { /* ignore */ }
    }
  };

  const seek = (tr, v) => {
    const a = audioRef.current;
    if (!a) return;
    if (currentRef.current !== tr.id) {
      // scrubbing a track that isn't loaded: load it paused at that position
      a.pause(); a.src = tr.audioUrl; setCurrent(tr.id); setDuration(Number(tr.durationSec) || 0); a.load();
      const once = () => { try { a.currentTime = v; } catch { /* ignore */ } a.removeEventListener("loadedmetadata", once); };
      a.addEventListener("loadedmetadata", once);
      setTime(v);
      return;
    }
    try { a.currentTime = v; } catch { /* ignore */ }
    setTime(v);
  };

  return (
    <main className="audio-page">
      <div className="audio-hero">
        <h2><span aria-hidden="true">🎶</span> {t("audioHeading")}</h2>
        <p>{t("audioSub")}</p>
        <p className="audio-guide">{t("audioGuide")}</p>
      </div>
      {tracks === null ? (
        <p className="audio-status" role="status"><span className="om spin-inline">ॐ</span> {t("audioLoading")}</p>
      ) : err ? (
        <p className="audio-status err" role="alert">{err}</p>
      ) : !tracks.length ? (
        <p className="audio-status">{t("audioEmpty")}</p>
      ) : (
        <>
          <p className="result-count">{t("tracksCount", { n: tracks.length })}</p>
          <ul className="track-list">
            {tracks.map((tr, i) => (
              <TrackItem key={tr.id} tr={tr} index={i} current={current} playing={playing} time={time} duration={duration}
                onToggle={toggle} onSeek={seek} looping={!!loopMap[tr.id]} onLoop={(id) => setLoopMap((m) => ({ ...m, [id]: !m[id] }))} expanded={!!expanded[tr.id]} error={playErr}
                onExpand={(id) => setExpanded((m) => ({ ...m, [id]: !m[id] }))} />
            ))}
          </ul>
        </>
      )}
      <audio ref={audioRef} preload="metadata" playsInline loop={!!(current && loopMap[current])}
        onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={(e) => { if (currentRef.current && loopMap[currentRef.current]) { e.currentTarget.currentTime = 0; e.currentTarget.play().catch(() => setPlaying(false)); } else { setPlaying(false); } }}
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime || 0)}
        onLoadedMetadata={(e) => { const d = e.currentTarget.duration; if (isFinite(d)) setDuration(d); }}
        onDurationChange={(e) => { const d = e.currentTarget.duration; if (isFinite(d)) setDuration(d); }}
        onError={() => { if (currentRef.current) { setPlayErr(true); setPlaying(false); } }} />
    </main>
  );
}
