import React, { useEffect, useState } from "react";
import { Avatar, AvatarPicker } from "./weapons.jsx";
import { BooksPanel } from "./BooksAdmin.jsx";
import { AccessMatrix } from "./AccessMatrix.jsx";
import { useLang, roleLabel, GenderSelect } from "./i18n.jsx";
import { normGender, isDocEmailVerified, resendVerificationEmail } from "./lib.js";
import { VerifyPill } from "./EmailVerify.jsx";
import { updateMyProfile, changeMyPassword, listUsers, adminAddUser, adminUpdate, adminDelete, adminSendReset, friendlyError, EMAIL_RE, OWNER_EMAIL, ROLES, DEFAULT_SISHYA_BOOKS } from "./lib.js";
import { PasswordInput } from "./PasswordInput.jsx";

export function Modal({ title, onClose, children, wide }) {
  const { t } = useLang();
  useEffect(() => {
    const k = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", k); document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", k); document.body.style.overflow = ""; };
  }, [onClose]);
  return (
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={"modal" + (wide ? " wide" : "")} role="dialog" aria-modal="true" aria-label={title}>
        <header><h2>{title}</h2><button className="x" onClick={onClose} aria-label={t("close")}>✕</button></header>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}

export function ProfileModal({ profile, isPassword, emailVerified = true, onVerified, onSaved, onClose }) {
  const { t } = useLang();
  const [f, setF] = useState({ firstName: profile.firstName || "", lastName: profile.lastName || "", mobile: profile.mobile || "",
    avatarType: profile.avatarType || "weapon", avatarValue: profile.avatarValue || "trishula", gender: normGender(profile.gender) });
  const [pw, setPw] = useState({ cur: "", next: "", confirm: "" });
  const [msg, setMsg] = useState(""); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  const [vMsg, setVMsg] = useState(""); const [vSent, setVSent] = useState(false);
  async function resendV() {
    setVMsg("");
    try { await resendVerificationEmail(); setVSent(true); setVMsg(t("verificationSent")); }
    catch { setVMsg(t("verificationSendFailed")); }
  }
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  async function save() {
    setErr(""); setMsg("");
    if (!f.firstName.trim()) return setErr(t("vFirstName"));
    if (f.mobile.trim() && !/^[+0-9][0-9 ()-]{5,18}$/.test(f.mobile.trim())) return setErr(t("vMobile"));
    setBusy(true);
    try {
      const fields = { firstName: f.firstName.trim(), lastName: f.lastName.trim(), mobile: f.mobile.trim(), avatarType: f.avatarType, avatarValue: f.avatarValue, gender: normGender(f.gender) };
      await updateMyProfile(profile.email, fields); onSaved(fields); setMsg(t("profileSaved"));
    } catch (x) { setErr(friendlyError(x)); } finally { setBusy(false); }
  }
  async function changePw() {
    setErr(""); setMsg("");
    if (pw.next.length < 6) return setErr(t("vNewPwLen"));
    if (pw.next !== pw.confirm) return setErr(t("vPwMatch"));
    setBusy(true);
    try { await changeMyPassword(pw.cur, pw.next); setPw({ cur: "", next: "", confirm: "" }); setMsg(t("pwChanged")); }
    catch (x) { setErr(friendlyError(x)); } finally { setBusy(false); }
  }
  return (
    <Modal title={t("myProfile")} onClose={onClose}>
      <div className="profile-head"><Avatar user={f} size={72} /><div><b>{f.firstName} {f.lastName}</b><br /><span className="muted">{profile.email}</span><br /><span className="profile-verify"><VerifyPill verified={emailVerified} />{!emailVerified && <> <button type="button" className="link-mini" disabled={vSent} onClick={resendV}>{t("resendShort")}</button></>}</span>{vMsg && <><br /><span className="muted small">{vMsg}</span></>}<br /><span className={"role role-" + profile.role}>{roleLabel(t, profile.role, f.gender)}</span></div></div>
      <div className="form">
        <div className="row2">
          <label>{t("firstName")}<input value={f.firstName} onChange={set("firstName")} /></label>
          <label>{t("lastName")}<input value={f.lastName} onChange={set("lastName")} /></label>
        </div>
        <div className="row2">
          <label>{t("mobile")}<input type="tel" value={f.mobile} onChange={set("mobile")} /></label>
          <label><span>{t("genderLabel")} <small className="muted opt">{t("genderOptional")}</small></span><GenderSelect value={f.gender} onChange={set("gender")} /></label>
        </div>
        <div className="field-title">{t("avatar")}</div>
        <AvatarPicker type={f.avatarType} value={f.avatarValue} onChange={(t, v) => setF((s) => ({ ...s, avatarType: t, avatarValue: v }))} />
        <button className="btn btn-primary" disabled={busy} onClick={save}>{t("saveProfile")}</button>
      </div>
      {isPassword ? (
        <div className="form pw-box">
          <div className="field-title">{t("changePassword")}</div>
          <label>{t("currentPw")}<PasswordInput autoComplete="current-password" value={pw.cur} onChange={(e) => setPw({ ...pw, cur: e.target.value })} /></label>
          <label>{t("newPw")}<PasswordInput autoComplete="new-password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} /></label>
          <label>{t("confirm")}<PasswordInput autoComplete="new-password" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} /></label>
          <button className="btn btn-ghost" disabled={busy} onClick={changePw}>{t("changePassword")}</button>
        </div>
      ) : <p className="muted small">{t("googlePw")}</p>}
      {err && <p className="err" role="alert">{err}</p>}
      {msg && <p className="ok">{msg}</p>}
    </Modal>
  );
}

const EMPTY = { firstName: "", lastName: "", mobile: "", gender: "", email: "", role: "tantric_sishya" };
const RoleOptions = () => { const { t } = useLang(); return Object.keys(ROLES).map((k) => <option key={k} value={k}>{t("role_" + k)}</option>); };

export function UsersPanel({ me }) {
  const { t } = useLang();
  const [users, setUsers] = useState(null);
  const [f, setF] = useState(EMPTY);
  const [err, setErr] = useState(""); const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);
  const load = () => listUsers().then(setUsers).catch((x) => setErr(friendlyError(x)));
  useEffect(() => { load(); }, []);
  const run = async (fn, ok) => { setErr(""); setMsg(""); setBusy(true); try { await fn(); setMsg(ok); await load(); } catch (x) { setErr(friendlyError(x)); } finally { setBusy(false); } };
  const activeAdmins = (users || []).filter((u) => u.role === "admin" && u.active).length;
  const locked = (u) => u.id === OWNER_EMAIL || u.id === me.email;

  async function add(e) {
    e.preventDefault();
    if (!f.firstName.trim() || !f.lastName.trim()) return setErr(t("vNames"));
    if (!EMAIL_RE.test(f.email.trim())) return setErr(t("vEmail"));
    run(async () => { await adminAddUser(f); setF(EMPTY); }, t("userAdded"));
  }
  return (
    <>
      <p className="muted small">{t("usersSummary", { n: users ? users.length : "…", a: activeAdmins })}</p>
      {err && <p className="err" role="alert">{err}</p>}
      {msg && <p className="ok">{msg}</p>}
      <div className="table-wrap">
        <table className="ua-table">
          <thead><tr><th></th><th>{t("colUserId")}</th><th>{t("colFirst")}</th><th>{t("colLast")}</th><th>{t("colMobile")}</th><th>{t("colSignin")}</th><th>{t("colVerified")}</th><th>{t("colRole")}</th><th>{t("genderLabel")}</th><th>{t("colStatus")}</th><th>{t("colActions")}</th></tr></thead>
          <tbody>
            {(users || []).map((u) => (
              <tr key={u.id} className={u.active ? "" : "disabled"}>
                <td data-l=""><Avatar user={u} size={36} /></td>
                <td data-l={t("colUserId")} className="uid">{u.id}</td>
                <td data-l={t("colFirst")}>{u.firstName || "—"}</td>
                <td data-l={t("colLast")}>{u.lastName || "—"}</td>
                <td data-l={t("colMobile")}>{u.mobile || "—"}</td>
                <td data-l={t("colSignin")}>{u.authProvider === "google" ? "Google" : t("emailLabel")}</td>
                <td data-l={t("colVerified")}><VerifyPill verified={isDocEmailVerified(u)} short /></td>
                <td data-l={t("colRole")}>
                  <select value={ROLES[u.role] ? u.role : "tantric_sishya"} disabled={busy || locked(u)} onChange={(e) => {
                    const role = e.target.value;
                    run(() => adminUpdate(u.id, { role, ...(role === "tantric_sishya" && !Array.isArray(u.allowedBooks) ? { allowedBooks: DEFAULT_SISHYA_BOOKS } : {}) }), t("roleUpdated"));
                  }}><RoleOptions /></select>
                  {u.role === "tantric_sishya" && <div className="muted small role-preview">{roleLabel(t, u.role, u.gender)}</div>}
                </td>
                <td data-l={t("genderLabel")}>
                  <GenderSelect value={normGender(u.gender)} disabled={busy} onChange={(e) => run(() => adminUpdate(u.id, { gender: e.target.value }), t("genderUpdated"))} />
                </td>
                <td data-l={t("colStatus")}><span className={"status " + (u.active ? "on" : "off")}>{u.active ? t("active") : t("disabled")}</span></td>
                <td data-l={t("colActions")} className="actions">
                  <button className="mini" disabled={busy || locked(u)} onClick={() => run(() => adminUpdate(u.id, { active: !u.active }), u.active ? t("userDisabled") : t("userEnabled"))}>{u.active ? t("disable") : t("enable")}</button>
                  <button className="mini" disabled={busy || u.authProvider === "google"} title={u.authProvider === "google" ? t("resetTitleGoogle") : t("resetTitleEmail")}
                    onClick={() => run(() => adminSendReset(u.id), t("resetSentTo", { id: u.id }))}>{t("resetPassword")}</button>
                  <button className="mini danger" disabled={busy || locked(u)} onClick={() => { if (confirm(t("deleteConfirm", { id: u.id }))) run(() => adminDelete(u.id), t("userDeleted")); }}>{t("delete")}</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!users && !err && <p className="muted">{t("loading")}</p>}
      </div>
      <form className="form add-user" onSubmit={add} noValidate>
        <div className="field-title">{t("addNewUser")}</div>
        <div className="row2">
          <label>{t("colFirst")}<input value={f.firstName} onChange={(e) => setF({ ...f, firstName: e.target.value })} /></label>
          <label>{t("colLast")}<input value={f.lastName} onChange={(e) => setF({ ...f, lastName: e.target.value })} /></label>
        </div>
        <div className="row2">
          <label>{t("emailLabel")}<input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></label>
          <label>{t("colMobile")}<input type="tel" value={f.mobile} onChange={(e) => setF({ ...f, mobile: e.target.value })} /></label>
        </div>
        <div className="row2">
          <label>{t("roleLabel")}<select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}><RoleOptions /></select></label>
          <label><span>{t("genderLabel")} <small className="muted opt">{t("genderOptional")}</small></span><GenderSelect value={f.gender} onChange={(e) => setF({ ...f, gender: e.target.value })} /></label>
        </div>
        <p className="muted small">{t("addUserNote")}</p>
        <button className="btn btn-primary" disabled={busy}>{t("addUser")}</button>
      </form>
    </>
  );
}

export function AdminModal({ me, onClose, onBooksChanged }) {
  const { t } = useLang();
  const [tab, setTab] = useState("users");
  return (
    <Modal title={t("admin")} onClose={onClose} wide>
      <div className="tabs admin-tabs" role="tablist">
        <button role="tab" aria-selected={tab === "users"} className={tab === "users" ? "on" : ""} onClick={() => setTab("users")}>{t("tabUsers")}</button>
        <button role="tab" aria-selected={tab === "books"} className={tab === "books" ? "on" : ""} onClick={() => setTab("books")}>{t("tabBooks")}</button>
        <button role="tab" aria-selected={tab === "matrix"} className={tab === "matrix" ? "on" : ""} onClick={() => setTab("matrix")}>{t("tabMatrix")}</button>
      </div>
      {tab === "users" ? <UsersPanel me={me} /> : tab === "books" ? <BooksPanel onChanged={onBooksChanged} /> : <AccessMatrix />}
    </Modal>
  );
}
