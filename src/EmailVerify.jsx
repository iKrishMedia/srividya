import React, { useCallback, useEffect, useRef, useState } from "react";
import { resendVerificationEmail, refreshEmailVerification, signOut } from "./lib.js";
import { useLang, LangToggle } from "./i18n.jsx";
import Emblem from "./Emblem.jsx";

const COOLDOWN_S = 60;

/**
 * Full-screen "Verify Your Email" gate for signed-in email/password users whose email is not verified yet
 * (new and existing accounts). Shown in place of the Catalog until they verify.
 */
export function VerifyEmailScreen({ email, onVerified }) {
  const { t } = useLang();
  const [msg, setMsg] = useState("");
  const [kind, setKind] = useState("info");
  const [busy, setBusy] = useState(false);
  const [cool, setCool] = useState(0);
  const [sentOnce, setSentOnce] = useState(false);
  const checking = useRef(false);
  const done = useRef(false);

  useEffect(() => {
    if (!cool) return;
    const id = setTimeout(() => setCool((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(id);
  }, [cool]);

  const check = useCallback(async (manual) => {
    if (checking.current || done.current) return;
    checking.current = true;
    if (manual) { setBusy(true); setMsg(""); }
    try {
      const ok = await refreshEmailVerification();
      if (ok) { done.current = true; onVerified && onVerified(); }
      else if (manual) { setKind("info"); setMsg(t("notVerifiedYet")); }
    } catch { if (manual) { setKind("err"); setMsg(t("verificationCheckFailed")); } }
    finally { checking.current = false; if (manual) setBusy(false); }
  }, [onVerified, t]);

  // auto-check when the user comes back to this tab (e.g. after clicking the link in their inbox)
  useEffect(() => {
    const h = () => { if (document.visibilityState === "visible") check(false); };
    document.addEventListener("visibilitychange", h);
    window.addEventListener("focus", h);
    const iv = setInterval(h, 15000);
    return () => { document.removeEventListener("visibilitychange", h); window.removeEventListener("focus", h); clearInterval(iv); };
  }, [check]);

  async function resend() {
    setBusy(true); setMsg("");
    try { await resendVerificationEmail(); setSentOnce(true); setKind("ok"); setMsg(t("verificationSent")); setCool(COOLDOWN_S); }
    catch (e) {
      setKind("err"); setMsg(t("verificationSendFailed"));
      if (e?.code === "auth/too-many-requests") setCool(COOLDOWN_S);
    } finally { setBusy(false); }
  }

  return (
    <div className="auth-wrap verify-wrap">
      <LangToggle floating />
      <div className="auth-card verify-card">
        <div className="brand">
          <Emblem size={64} className="brand-emblem" />
          <h1>{t("verifyGateTitle")}</h1>
          <div className="divider"><span>❀</span></div>
        </div>
        <p className="verify-email"><span className="muted small">{t("emailId")}</span><br /><b>{email}</b></p>
        <p className="verify-text">{t("verifyGateText")}</p>
        <p className="muted small verify-spam">📥 {t("verifySpamNote")}</p>
        {msg && <p className={kind === "err" ? "err" : kind === "ok" ? "ok" : "notice"} role="status">{msg}</p>}
        <div className="verify-actions">
          <button type="button" className="btn btn-primary" disabled={busy || cool > 0} onClick={resend}>
            ✉ {sentOnce ? t("resendVerification") : t("sendVerification")}{cool > 0 ? " (" + cool + "s)" : ""}
          </button>
          <button type="button" className="btn btn-gold verify-continue" disabled={busy} onClick={() => check(true)}>✓ {t("verifiedContinue")}</button>
          <button type="button" className="btn btn-ghost" onClick={() => signOut()}>⎋ {t("signOut")}</button>
        </div>
        <p className="muted small verify-auto">{t("verifyAutoNote")}</p>
      </div>
    </div>
  );
}

/** Small status pill: green "Verified Email ✓" or amber "Unverified Email". */
export function VerifyPill({ verified, short }) {
  const { t } = useLang();
  const label = verified ? t(short ? "verifiedShort" : "verifiedEmail") : t(short ? "unverifiedShort" : "unverifiedEmail");
  return <span className={"vpill " + (verified ? "vp-ok" : "vp-no")} title={verified ? t("verifiedEmail") : t("unverifiedEmail")}>{verified ? "" : "⚠ "}{label}</span>;
}
