import React, { useState } from "react";
import { emailSignIn, registerWithEmail, googleSignIn, resetPassword, friendlyError, EMAIL_RE } from "./lib.js";
import { AvatarPicker } from "./weapons.jsx";
import { useLang, LangToggle, GenderSelect } from "./i18n.jsx";
import { PasswordInput } from "./PasswordInput.jsx";
import Emblem from "./Emblem.jsx";
import { BUILD_TIME } from "./versionCheck.js";

function GoogleBtn({ onError, busy, setBusy }) {
  const { t } = useLang();
  return (
    <button type="button" className="btn btn-google" disabled={busy} onClick={async () => {
      onError(""); setBusy(true);
      try { await googleSignIn(); } catch (e) { onError(friendlyError(e)); } finally { setBusy(false); }
    }}>
      <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.7 13.3l7.9 6.1C12.5 13.6 17.8 9.5 24 9.5z"/><path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.7c4.3-4 6.9-9.9 6.9-17.1z"/><path fill="#FBBC05" d="M10.6 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.1C1 16.6 0 20.2 0 24s1 7.4 2.7 10.7l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.7c-2.1 1.4-4.8 2.3-8.5 2.3-6.2 0-11.5-4.1-13.4-9.9l-7.9 6.1C6.6 42.6 14.6 48 24 48z"/></svg>
      <span className="g-txt"><span>{t("googleContinue")}</span><small>{t("gmailOnly")}</small></span>
    </button>
  );
}

export default function AuthScreen({ notice }) {
  const { t } = useLang();
  const [tab, setTab] = useState("signin");
  const [err, setErr] = useState("");
  const [info, setInfo] = useState("");
  const [busy, setBusy] = useState(false);
  const [si, setSi] = useState({ email: "", password: "" });
  const [rg, setRg] = useState({ firstName: "", lastName: "", email: "", mobile: "", gender: "", password: "", confirm: "", avatarType: "weapon", avatarValue: "trishula" });
  const go = (x) => { setTab(x); setErr(""); setInfo(""); };

  async function onSignIn(e) {
    e.preventDefault(); setErr(""); setInfo("");
    if (!EMAIL_RE.test(si.email.trim())) return setErr(t("vEmail"));
    if (!si.password) return setErr(t("vPassword"));
    setBusy(true);
    try { await emailSignIn(si.email, si.password); } catch (x) { setErr(friendlyError(x)); } finally { setBusy(false); }
  }
  async function onForgot() {
    setErr(""); setInfo("");
    if (!EMAIL_RE.test(si.email.trim())) return setErr(t("vEmailFirst"));
    try { await resetPassword(si.email); setInfo(t("resetSent")); }
    catch (x) { setErr(friendlyError(x)); }
  }
  async function onRegister(e) {
    e.preventDefault(); setErr("");
    const f = rg;
    if (!f.firstName.trim() || !f.lastName.trim()) return setErr(t("vNames"));
    if (!EMAIL_RE.test(f.email.trim())) return setErr(t("vEmail"));
    if (!/^[+0-9][0-9 ()-]{5,18}$/.test(f.mobile.trim())) return setErr(t("vMobile"));
    if (f.password.length < 6) return setErr(t("vPwLen"));
    if (f.password !== f.confirm) return setErr(t("vPwMatch"));
    setBusy(true);
    try { await registerWithEmail(f); } catch (x) { setErr(friendlyError(x)); setBusy(false); }
  }
  const set = (setter, k) => (e) => setter((s) => ({ ...s, [k]: e.target.value }));

  return (
    <div className="auth-wrap">
      <LangToggle floating />
      <div className="auth-card">
        <div className="brand">
          <Emblem size={76} className="brand-emblem" />
          <h1>{t("siteTitle")}</h1>
          <p className="brand-en">{t("siteSub")}</p>
          <div className="divider"><span>❀</span></div>
          <p className="brand-sub">{t("brandSub")}</p>
          <div className="welcome-box">
            <p className="welcome-title">{t("welcomeTitle")}</p>
            <ul className="welcome-list">
              <li><span aria-hidden="true">📖</span><span>{t("hl1")}</span></li>
              <li><span aria-hidden="true">🗂️</span><span>{t("hl2")}</span></li>
              <li><span aria-hidden="true">🎶</span><span>{t("hl3")}</span></li>
            </ul>
          </div>
        </div>
        {notice && <div className="notice">{notice}</div>}
        <div className="tabs" role="tablist">
          <button role="tab" aria-selected={tab === "signin"} className={tab === "signin" ? "on" : ""} onClick={() => go("signin")}>{t("signIn")}</button>
          <button role="tab" aria-selected={tab === "register"} className={tab === "register" ? "on" : ""} onClick={() => go("register")}>{t("register")}</button>
        </div>
        <GoogleBtn onError={setErr} busy={busy} setBusy={setBusy} />
        <div className="or"><span>{t("orEmail")}</span></div>
        {tab === "signin" ? (
          <form onSubmit={onSignIn} className="form" noValidate>
            <label>{t("emailId")}<input type="email" autoComplete="username" value={si.email} onChange={set(setSi, "email")} placeholder="you@example.com" /></label>
            <label>{t("password")}<PasswordInput autoComplete="current-password" value={si.password} onChange={set(setSi, "password")} /></label>
            <button type="button" className="link" onClick={onForgot}>{t("forgot")}</button>
            {err && <p className="err" role="alert">{err}</p>}
            {info && <p className="ok">{info}</p>}
            <button className="btn btn-primary" disabled={busy}>{busy ? "…" : t("signIn")}</button>
          </form>
        ) : (
          <form onSubmit={onRegister} className="form" noValidate>
            <div className="row2">
              <label>{t("firstName")}<input autoComplete="given-name" value={rg.firstName} onChange={set(setRg, "firstName")} /></label>
              <label>{t("lastName")}<input autoComplete="family-name" value={rg.lastName} onChange={set(setRg, "lastName")} /></label>
            </div>
            <label>{t("emailIdUser")}<input type="email" autoComplete="email" value={rg.email} onChange={set(setRg, "email")} placeholder="you@example.com" /></label>
            <p className="muted small verify-hint">✉ {t("verifyHint")}</p>
            <div className="row2">
              <label>{t("mobile")}<input type="tel" autoComplete="tel" value={rg.mobile} onChange={set(setRg, "mobile")} placeholder="+1 555 123 4567" /></label>
              <label><span>{t("genderLabel")} <small className="muted opt">{t("genderOptional")}</small></span><GenderSelect value={rg.gender} onChange={set(setRg, "gender")} /></label>
            </div>
            <label>{t("password")}<PasswordInput autoComplete="new-password" value={rg.password} onChange={set(setRg, "password")} placeholder="min 6" /></label>
            <label>{t("confirm")}<PasswordInput autoComplete="new-password" value={rg.confirm} onChange={set(setRg, "confirm")} /></label>
            <div className="field-title">{t("yourAvatar")}</div>
            <AvatarPicker type={rg.avatarType} value={rg.avatarValue} onChange={(ty, v) => setRg((s) => ({ ...s, avatarType: ty, avatarValue: v }))} />
            {err && <p className="err" role="alert">{err}</p>}
            <button className="btn btn-primary" disabled={busy}>{busy ? "…" : t("createAccount")}</button>
          </form>
        )}
        {tab === "signin" && err && <p className="hint">{t("googleHint")}</p>}
      </div>
      <p className="foot">{t("authFoot")}{BUILD_TIME ? <span className="build-ts"><br />Updated {BUILD_TIME}</span> : null}</p>
    </div>
  );
}
