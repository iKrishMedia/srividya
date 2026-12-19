import React, { useEffect, useMemo, useState } from "react";
import { useLang, roleLabel } from "./i18n.jsx";
import { listBooks, listUsers, adminSetAllowedBooks, CATEGORIES, ROLES, DEFAULT_SISHYA_BOOKS, hasFullAccess, friendlyError } from "./lib.js";
import { Avatar } from "./weapons.jsx";

const allowedOf = (u) => (Array.isArray(u.allowedBooks) ? u.allowedBooks : DEFAULT_SISHYA_BOOKS);

/** Admin-only grid: rows = books, columns = users, cells = access checkboxes (writes user_access/{id}.allowedBooks). */
export function AccessMatrix() {
  const { lang, t } = useLang();
  const [books, setBooks] = useState(null);
  const [users, setUsers] = useState(null);
  const [q, setQ] = useState(""); const [cat, setCat] = useState("all");
  const [saving, setSaving] = useState({}); const [err, setErr] = useState(""); const [saved, setSaved] = useState("");
  useEffect(() => {
    Promise.all([listBooks({ includeInactive: true }), listUsers()])
      .then(([b, u]) => { setBooks(b); setUsers(u.sort((a, c) => order(a) - order(c) || a.id.localeCompare(c.id))); })
      .catch((x) => setErr(friendlyError(x)));
  }, []);
  const order = (u) => ({ admin: 0, tantric_guru: 1 }[u.role] ?? 2);
  const rows = useMemo(() => (books || []).filter((b) => (cat === "all" || b.category === cat) &&
    (!q.trim() || [b.id, b.teluguTitle, b.englishTitle, CATEGORIES[b.category]].some((f) => (f || "").toLowerCase().includes(q.trim().toLowerCase())))), [books, q, cat]);

  async function setAllowed(u, next) {
    const prev = allowedOf(u);
    const sorted = [...new Set(next)].sort();
    setUsers((list) => list.map((x) => (x.id === u.id ? { ...x, allowedBooks: sorted } : x)));
    setSaving((s) => ({ ...s, [u.id]: (s[u.id] || 0) + 1 })); setErr(""); setSaved("");
    try { await adminSetAllowedBooks(u.id, sorted); setSaved(t("savedAccess", { u: u.firstName || u.id })); }
    catch (x) { setUsers((list) => list.map((y) => (y.id === u.id ? { ...y, allowedBooks: prev } : y))); setErr(friendlyError(x)); }
    finally { setSaving((s) => ({ ...s, [u.id]: s[u.id] - 1 })); }
  }
  const toggle = (u, id) => { const a = allowedOf(u); setAllowed(u, a.includes(id) ? a.filter((x) => x !== id) : [...a, id]); };

  if (err && !books) return <p className="err">{err}</p>;
  if (!books || !users) return <p className="muted">{t("matrixLoading")}</p>;
  const anySaving = Object.values(saving).some((n) => n > 0);
  return (
    <div className="matrix-wrap">
      <div className="matrix-tools">
        <input className="search" type="search" placeholder={t("filterBooks")} value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={cat} onChange={(e) => setCat(e.target.value)}>
          <option value="all">{t("allTopics")}</option>
          {Object.keys(CATEGORIES).map((k) => <option key={k} value={k}>{t("cat_" + k)}</option>)}
        </select>
        <span className={"save-state" + (anySaving ? " busy" : "")}>{anySaving ? t("saving") : saved || t("changesInstant")}</span>
      </div>
      {err && <p className="err" role="alert">{err}</p>}
      <p className="muted small">{t("matrixSummary", { b: rows.length, u: users.length })}</p>
      <div className="matrix-scroll">
        <table className="matrix">
          <thead>
            <tr>
              <th className="corner">{t("bookUser")}</th>
              {users.map((u) => (
                <th key={u.id} className={"ucol" + (u.active ? "" : " inactive")} title={u.id}>
                  <div className="uhead">
                    <Avatar user={u} size={30} />
                    <span className="uname">{[u.firstName, u.lastName].filter(Boolean).join(" ") || u.id}</span>
                    <span className={"rbadge r-" + u.role}>{roleLabel(t, u.role, u.gender)}</span>
                    {!u.active && <span className="rbadge r-off">{t("disabled")}</span>}
                    {hasFullAccess(u.role) ? <span className="full">{t("fullAccess")}</span> : (
                      <span className="col-actions">
                        <button className="mini" disabled={!!saving[u.id]} onClick={() => setAllowed(u, books.map((b) => b.id))}>{t("allBtn")}</button>
                        <button className="mini" disabled={!!saving[u.id]} onClick={() => setAllowed(u, DEFAULT_SISHYA_BOOKS)}>{t("default2")}</button>
                        <button className="mini" disabled={!!saving[u.id]} onClick={() => setAllowed(u, [])}>{t("none")}</button>
                      </span>
                    )}
                    {!hasFullAccess(u.role) && <span className="cnt">{allowedOf(u).length} / {books.length}</span>}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((b) => (
              <tr key={b.id}>
                <th className="brow">
                  <div className="bcell">
                    <img src={b.thumbnail} alt="" loading="lazy" />
                    <div className="btxt">
                      <span className="bnum">#{b.id}{b.defaultForSishya ? <span className="def-badge">{t("defaultSishya")}</span> : null}</span>
                      <b>{b.teluguTitle}</b>
                      <small>{b.englishTitle}</small>
                      <em>{CATEGORIES[b.category] ? t("cat_" + b.category) : ""}</em>
                    </div>
                  </div>
                </th>
                {users.map((u) => {
                  const full = hasFullAccess(u.role);
                  const on = full || allowedOf(u).includes(b.id);
                  return (
                    <td key={u.id} className={"cell" + (on ? " on" : "")}>
                      <label title={full ? t("fullAccess") + " (" + roleLabel(t, u.role, u.gender) + ")" : t(on ? "revoke" : "grant") + ": " + b.englishTitle + " — " + u.id}>
                        <input type="checkbox" checked={on} disabled={full || !!saving[u.id]} onChange={() => toggle(u, b.id)}
                          aria-label={(u.firstName || u.id) + " — " + b.englishTitle} />
                      </label>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
