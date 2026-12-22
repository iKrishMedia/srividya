import React, { useEffect, useMemo, useState } from "react";
import { collection, getDocs } from "firebase/firestore";
import { db, friendlyError, hasFullAccess } from "./lib.js";
import { useLang } from "./i18n.jsx";
import { navigate } from "./Audio.jsx";

const MONTHS_TE = [
  "జనవరి", "ఫిబ్రవరి", "మార్చి", "ఏప్రిల్", "మే", "జూన్",
  "జులై", "ఆగస్టు", "సెప్టెంబర్", "అక్టోబర్", "నవంబర్", "డిసెంబర్",
];
const MONTHS_EN = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function formatDate(iso, lang) {
  if (!iso) return "";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso));
  if (!m) return String(iso);
  const year = m[1], monIdx = Number(m[2]) - 1, day = Number(m[3]);
  const mon = (lang === "en" ? MONTHS_EN : MONTHS_TE)[monIdx] || m[2];
  return `${mon} ${day}, ${year}`;
}

function slugFromLocation() {
  const p = (window.location.pathname || "").replace(/\/+$/, "");
  if (p.startsWith("/articles/")) return decodeURIComponent(p.slice("/articles/".length));
  return "";
}

export default function ArticlesTab({ profile }) {
  const { lang, t } = useLang();
  const allowed = hasFullAccess(profile?.role);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [selectedSlug, setSelectedSlug] = useState(slugFromLocation);

  useEffect(() => {
    const sync = () => setSelectedSlug(slugFromLocation());
    window.addEventListener("popstate", sync);
    window.addEventListener("tantra:route", sync);
    return () => {
      window.removeEventListener("popstate", sync);
      window.removeEventListener("tantra:route", sync);
    };
  }, []);

  useEffect(() => {
    if (!allowed) { setLoading(false); return; }
    let alive = true;
    (async () => {
      try {
        setLoading(true);
        setErr("");
        const snap = await getDocs(collection(db, "articles"));
        if (!alive) return;
        const list = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .filter((a) => a.active !== false)
          .sort((a, b) => (a.order ?? 999) - (b.order ?? 999) || String(b.publishedDate || "").localeCompare(String(a.publishedDate || "")));
        setItems(list);
      } catch (e) {
        if (alive) setErr(friendlyError(e));
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, [allowed]);

  const activeArticle = useMemo(() => {
    if (!items.length) return null;
    if (selectedSlug) {
      return items.find((a) => a.slug === selectedSlug || a.id === selectedSlug) || items[0];
    }
    return items.length === 1 ? items[0] : null;
  }, [items, selectedSlug]);

  if (!allowed) return null;

  const isEn = lang === "en";
  const pick = (te, en) => (isEn ? (en || te) : (te || en));

  if (loading) {
    return (
      <main className="articles-wrap">
        <div className="state-box"><div className="om spin">ॐ</div><p>{t("articlesLoading")}</p></div>
      </main>
    );
  }

  if (err) {
    return (
      <main className="articles-wrap">
        <div className="state-box err"><h3>{t("articlesError")}</h3><p>{err}</p></div>
      </main>
    );
  }

  if (!items.length) {
    return (
      <main className="articles-wrap">
        <div className="state-box"><p>{t("articlesEmpty")}</p></div>
      </main>
    );
  }

  // List view when multiple articles exist and none is explicitly selected
  if (!activeArticle) {
    return (
      <main className="articles-wrap">
        <section className="articles-hero">
          <div className="articles-hero-top">
            <span className="guru-badge">🔒 {t("guruOnlyBadge")}</span>
          </div>
          <h1>{t("articlesHeading")}</h1>
          <p>{t("articlesSub")}</p>
        </section>
        <div className="articles-list">
          {items.map((art) => (
            <article key={art.id} className="article-card" onClick={() => { navigate(`/articles/${art.slug || art.id}`); window.scrollTo(0, 0); }}>
              <div className="article-meta-row">
                {art.audience === "guru_only" && <span className="guru-badge">🔒 {t("guruOnlyBadge")}</span>}
                <span className="article-cat">{pick(art.categoryTe, art.categoryEn)}</span>
                <span className="article-date">{formatDate(art.publishedDate, lang)}</span>
              </div>
              <h2>{pick(art.titleTe, art.titleEn)}</h2>
              <p className="article-card-sub">{pick(art.subtitleTe, art.subtitleEn)}</p>
              <p className="article-card-sum">{pick(art.summaryTe, art.summaryEn)}</p>
              <div className="article-card-foot">
                <span>{pick(art.readingTimeTe, art.readingTimeEn)}</span>
                <span className="article-read-cta">{t("articleReadFull")}</span>
              </div>
            </article>
          ))}
        </div>
      </main>
    );
  }

  const sections = Array.isArray(activeArticle.sections) ? activeArticle.sections : [];
  const table = activeArticle.comparisonTable || null;
  const bib = activeArticle.bibliography || null;

  return (
    <main className="articles-wrap">
      <div className="article-toolbar no-print">
        {items.length > 1 ? (
          <button type="button" className="btn btn-ghost" onClick={() => { navigate("/articles"); window.scrollTo(0, 0); }}>
            {t("articleBackToList")}
          </button>
        ) : <div />}
        <button type="button" className="btn btn-ghost" onClick={() => window.print()}>
          🖨 {t("articlePrint")}
        </button>
      </div>

      <article className="article-sheet">
        <header className="article-head">
          <div className="article-meta-row">
            {activeArticle.audience === "guru_only" && (
              <span className="guru-badge">🔒 {t("guruOnlyBadge")}</span>
            )}
            {(activeArticle.categoryTe || activeArticle.categoryEn) && (
              <span className="article-cat">{pick(activeArticle.categoryTe, activeArticle.categoryEn)}</span>
            )}
            {activeArticle.publishedDate && (
              <span className="article-date">
                {t("articlePublished")}: <b>{formatDate(activeArticle.publishedDate, lang)}</b>
              </span>
            )}
            {(activeArticle.readingTimeTe || activeArticle.readingTimeEn) && (
              <span className="article-time">· {pick(activeArticle.readingTimeTe, activeArticle.readingTimeEn)}</span>
            )}
          </div>
          <h1 className="article-title">{pick(activeArticle.titleTe, activeArticle.titleEn)}</h1>
          {(activeArticle.subtitleTe || activeArticle.subtitleEn) && (
            <p className="article-subtitle">{pick(activeArticle.subtitleTe, activeArticle.subtitleEn)}</p>
          )}
          {(activeArticle.summaryTe || activeArticle.summaryEn) && (
            <div className="article-summary">{pick(activeArticle.summaryTe, activeArticle.summaryEn)}</div>
          )}
        </header>

        <nav className="article-toc no-print" aria-label={t("articleToc")}>
          <div className="article-toc-title">{t("articleToc")}</div>
          <ol>
            {sections.map((s) => (
              <li key={s.id}>
                <a href={`#sec-${s.id}`}>{pick(s.headingTe, s.headingEn)}</a>
              </li>
            ))}
            {table && (
              <li><a href="#sec-comparison">{pick(table.headingTe, table.headingEn)}</a></li>
            )}
            {bib && (
              <li><a href="#sec-bibliography">{pick(bib.headingTe, bib.headingEn)}</a></li>
            )}
          </ol>
        </nav>

        <div className="article-body">
          {sections.map((sec) => {
            const paras = isEn ? (sec.paragraphsEn || sec.paragraphsTe || []) : (sec.paragraphsTe || sec.paragraphsEn || []);
            const quotes = Array.isArray(sec.quotes) ? sec.quotes : [];
            const bullets = isEn ? (sec.bulletsEn || sec.bulletsTe || []) : (sec.bulletsTe || sec.bulletsEn || []);
            return (
              <section key={sec.id} id={`sec-${sec.id}`} className="article-sec">
                <h2>{pick(sec.headingTe, sec.headingEn)}</h2>
                {paras.map((p, idx) => <p key={idx} className="article-para">{p}</p>)}
                {quotes.map((q, qIdx) => (
                  <blockquote key={qIdx} className="shloka-box">
                    <div className="shloka-sanskrit">
                      {pick(q.sanskritTe, q.sanskritEn)}
                    </div>
                    <div className="shloka-meaning">
                      <span className="shloka-lbl">{t("articleMeaning")}: </span>
                      {pick(q.meaningTe, q.meaningEn)}
                    </div>
                    <footer className="shloka-cite">
                      — {pick(q.citationTe, q.citationEn)}
                    </footer>
                  </blockquote>
                ))}
                {bullets.length > 0 && (
                  <ul className="article-bullets">
                    {bullets.map((b, bIdx) => <li key={bIdx}>{b}</li>)}
                  </ul>
                )}
              </section>
            );
          })}

          {table && (
            <section id="sec-comparison" className="article-sec">
              <h2>{pick(table.headingTe, table.headingEn)}</h2>
              <div className="article-table-wrap">
                <table className="article-table">
                  <thead>
                    <tr>
                      {(isEn ? table.headersEn : table.headersTe).map((h, i) => (
                        <th key={i}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {(table.rows || []).map((row, rIdx) => (
                      <tr key={rIdx}>
                        {(isEn ? row.cellsEn : row.cellsTe).map((cell, cIdx) => (
                          <td key={cIdx} className={cIdx === 0 ? "col-makara" : ""}>{cell}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {bib && (
            <section id="sec-bibliography" className="article-sec">
              <h2>{pick(bib.headingTe, bib.headingEn)}</h2>
              <div className="bib-list">
                {(bib.items || []).map((item, idx) => (
                  <div key={idx} className="bib-item">
                    <span className="bib-num">{t("articleBookRef")}{item.bookNo}</span>
                    <div className="bib-text">
                      <div className="bib-title">{pick(item.titleTe, item.titleEn)}</div>
                      <div className="bib-cite">{pick(item.citationsTe, item.citationsEn)}</div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </article>
    </main>
  );
}
