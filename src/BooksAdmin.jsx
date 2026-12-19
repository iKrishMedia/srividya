import React, { useEffect, useState } from "react";
import { useLang } from "./i18n.jsx";
import { listBooks, saveBook, nextBookId, CATEGORIES, friendlyError, driveIdFrom } from "./lib.js";

const BLANK = { teluguTitle: "", englishTitle: "", category: "shakti", authorLabel: "రచయిత", authorTe: "", authorEn: "", description: "", descriptionEn: "",
  pages: "", sizeMB: "", thumbnail: "/covers/", driveShortLink: "", mirrorLink: "", contentsText: "", active: true };

function BookEditor({ book, onCancel, onSaved }) {
  const { t } = useLang();
  const isNew = !book.id;
  const [f, setF] = useState(() => ({ ...BLANK, ...book, contentsText: (book.contents || []).join("\n") }));
  const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));
  async function save(e) {
    e.preventDefault(); setErr("");
    if (!f.teluguTitle.trim() || !f.englishTitle.trim()) return setErr(t("vTitles"));
    if (f.driveShortLink && !driveIdFrom(f.driveShortLink)) return setErr(t("vDrive"));
    if (f.mirrorLink && !/^https:\/\//.test(f.mirrorLink.trim())) return setErr(t("vMirror"));
    setBusy(true);
    try {
      const ids = isNew ? await nextBookId() : { id: book.id, order: book.order };
      const { contentsText, ...rest } = f;
      await saveBook(ids.id, {
        ...rest, order: Number(ids.order), pages: Number(f.pages) || 0, sizeMB: Number(f.sizeMB) || 0,
        mirrorLink: f.mirrorLink.trim(), driveShortLink: f.driveShortLink.trim(), thumbnail: f.thumbnail.trim(),
        contents: contentsText.split("\n").map((s) => s.trim()).filter(Boolean),
        ...(isNew ? { createdAt: new Date().toISOString() } : {}),
      });
      onSaved();
    } catch (x) { setErr(friendlyError(x)); setBusy(false); }
  }
  return (
    <form className="form book-editor" onSubmit={save} noValidate>
      <div className="field-title">{isNew ? t("addBookTitle") : t("editBookTitle", { id: book.id })}</div>
      <div className="editor-grid">
        <div className="editor-thumb">{f.thumbnail && f.thumbnail !== "/covers/" ? <img src={f.thumbnail} alt="" /> : <div className="photo-empty">cover</div>}</div>
        <div className="form">
          <label>{t("teluguTitleL")}<input value={f.teluguTitle} onChange={set("teluguTitle")} /></label>
          <label>{t("englishTitleL")}<input value={f.englishTitle} onChange={set("englishTitle")} /></label>
          <div className="row2">
            <label>{t("colCategory")}<select value={f.category} onChange={set("category")}>{Object.keys(CATEGORIES).map((k) => <option key={k} value={k}>{t("cat_" + k)}</option>)}</select></label>
            <label>{t("thumbL")}<input value={f.thumbnail} onChange={set("thumbnail")} placeholder="/covers/44.jpg" /></label>
          </div>
        </div>
      </div>
      <div className="row2">
        <label>{t("authorLabelL")}<input value={f.authorLabel} onChange={set("authorLabel")} placeholder="రచయిత / సంపాదకుడు" /></label>
        <label>{t("authorTeL")}<input value={f.authorTe} onChange={set("authorTe")} /></label>
      </div>
      <label>{t("authorEnL")}<input value={f.authorEn} onChange={set("authorEn")} /></label>
      <label>{t("descL")}<textarea rows="4" value={f.description} onChange={set("description")} /></label>
      <label>{t("descEnL")}<textarea rows="4" value={f.descriptionEn || ""} onChange={set("descriptionEn")} /></label>
      <div className="row2">
        <label>{t("pagesL")}<input type="number" min="0" value={f.pages} onChange={set("pages")} /></label>
        <label>{t("sizeL")}<input type="number" min="0" step="0.1" value={f.sizeMB} onChange={set("sizeMB")} /></label>
      </div>
      <label>{t("driveL")}<input value={f.driveShortLink} onChange={set("driveShortLink")} placeholder={t("drivePh")} /></label>
      <label>{t("mirrorL")}<input value={f.mirrorLink} onChange={set("mirrorLink")} placeholder="https://…" /></label>
      <label>{t("tocL")}<textarea rows="6" value={f.contentsText} onChange={set("contentsText")} /></label>
      <label className="check"><input type="checkbox" checked={f.active !== false} onChange={set("active")} /> {t("activeVisible")}</label>
      {err && <p className="err" role="alert">{err}</p>}
      <div className="editor-actions">
        <button type="button" className="btn btn-ghost" onClick={onCancel}>{t("cancel")}</button>
        <button className="btn btn-primary" disabled={busy}>{busy ? "…" : t("saveBook")}</button>
      </div>
    </form>
  );
}

export function BooksPanel({ onChanged }) {
  const { t } = useLang();
  const [books, setBooks] = useState(null);
  const [edit, setEdit] = useState(null);
  const [err, setErr] = useState(""); const [msg, setMsg] = useState("");
  const load = () => listBooks({ includeInactive: true }).then(setBooks).catch((x) => setErr(friendlyError(x)));
  useEffect(() => { load(); }, []);
  if (edit) return <BookEditor book={edit} onCancel={() => setEdit(null)} onSaved={() => { setEdit(null); setMsg(t("bookSaved")); load(); onChanged && onChanged(); }} />;
  return (
    <>
      <div className="books-head">
        <p className="muted small">{t("booksSummary", { n: books ? books.length : "…" })}</p>
        <button className="btn btn-primary add-book" onClick={() => { setMsg(""); setEdit({}); }}>{t("addBook")}</button>
      </div>
      {err && <p className="err" role="alert">{err}</p>}
      {msg && <p className="ok">{msg}</p>}
      <div className="table-wrap">
        <table className="ua-table books-table">
          <thead><tr><th>#</th><th>{t("colCover")}</th><th>{t("colTitle")}</th><th>{t("colCategory")}</th><th>{t("colDrive")}</th><th>{t("colMirror")}</th><th>{t("colStatus")}</th><th></th></tr></thead>
          <tbody>
            {(books || []).map((b) => (
              <tr key={b.id} className={b.active === false ? "disabled" : ""}>
                <td data-l="#">{b.id}</td>
                <td data-l={t("colCover")}><img className="bt-thumb" src={b.thumbnail} alt="" loading="lazy" /></td>
                <td data-l={t("colTitle")}><div className="bt-title"><b>{b.teluguTitle}</b><small>{b.englishTitle}</small></div></td>
                <td data-l={t("colCategory")}>{CATEGORIES[b.category] ? t("cat_" + b.category) : b.category}</td>
                <td data-l={t("colDrive")}>{b.driveShortLink ? <a className="bt-link" href={b.driveShortLink} target="_blank" rel="noopener noreferrer">…{(b.driveFileId || "").slice(-6)} ↗</a> : "—"}</td>
                <td data-l={t("colMirror")}>{b.mirrorLink ? <a className="bt-link" href={b.mirrorLink} target="_blank" rel="noopener noreferrer">{t("mirror")}</a> : <span className="muted">—</span>}</td>
                <td data-l={t("colStatus")}><span className={"status " + (b.active === false ? "off" : "on")}>{b.active === false ? t("hidden") : t("active")}</span>{b.defaultForSishya ? <span className="def-badge">{t("defaultSishya")}</span> : null}</td>
                <td data-l="" className="actions"><button className="mini" onClick={() => { setMsg(""); setEdit(b); }}>{t("edit")}</button></td>
              </tr>
            ))}
          </tbody>
        </table>
        {!books && !err && <p className="muted" style={{ padding: 12 }}>{t("loading")}</p>}
      </div>
    </>
  );
}
