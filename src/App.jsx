import React, { useEffect, useState } from "react";
import AuthScreen from "./Auth.jsx";
import Catalog from "./Catalog.jsx";
import { ProfileModal, AdminModal } from "./Modals.jsx";
import { Avatar } from "./weapons.jsx";
import { watchAuth, completeGoogleRedirect, loadProfile, signOut, friendlyError, isOwner, OWNER_EMAIL, hasFullAccess } from "./lib.js";
import { useLang, LangToggle } from "./i18n.jsx";
import { startAutoUpdate, BUILD_TIME } from "./versionCheck.js";
import { VerifyEmailScreen } from "./EmailVerify.jsx";
import AudioTab, { SectionTabs, useRoute, navigate } from "./Audio.jsx";
import ArticlesTab from "./Articles.jsx";
import Emblem from "./Emblem.jsx";

export default function App() {
  const { t } = useLang();
  const [state, setState] = useState({ phase: "loading" });
  const [modal, setModal] = useState(null);
  const [notice, setNotice] = useState("");
  const [booksKey, setBooksKey] = useState(0);
  const route = useRoute();

  useEffect(() => startAutoUpdate(), []);

  // Strictly guard Guru-only routes: redirect Sishya away from /articles before rendering or fetching
  useEffect(() => {
    if (state.phase === "in" && route === "articles") {
      const full = hasFullAccess(state.profile?.role) || isOwner(state.user);
      if (!full) navigate("/books", { replace: true });
    }
  }, [state.phase, state.profile?.role, state.user, route]);

  useEffect(() => {
    completeGoogleRedirect().catch((e) => setNotice(friendlyError(e)));
    return watchAuth(async (user) => {
    if (!user) return setState({ phase: "out" });
    if (user.isAnonymous || !user.email) { await signOut(); return setState({ phase: "out" }); }
    const google = user.providerData.some((p) => p.providerId === "google.com");
    if (google && !user.email.toLowerCase().endsWith("@gmail.com")) { await signOut(); return; }
    try {
      const profile = await loadProfile(user);
      setState({ phase: profile.active ? "in" : "disabled", user, profile, google });
    } catch (e) { setNotice(friendlyError(e)); await signOut(); }
    });
  }, []);

  if (state.phase === "loading") return <div className="splash"><div className="om spin">ॐ</div></div>;
  if (state.phase === "out") return <AuthScreen notice={notice} />;
  const { profile, user, google } = state;
  const admin = profile.role === "admin" || isOwner(user);
  const fullAccess = hasFullAccess(profile.role) || admin;
  // Firebase User keeps email/providerData as prototype getters, so never spread it; track verification in its own flag
  // owner account stays accessible even if it were ever a password sign-in
  const ownerAcct = (user.email || "").toLowerCase() === OWNER_EMAIL;
  const unverified = !google && !ownerAcct && !user.emailVerified && !state.emailVerified;
  const name = [profile.firstName, profile.lastName].filter(Boolean).join(" ") || profile.email;

  if (unverified) return <VerifyEmailScreen email={user.email} onVerified={() => setState((s) => (s.user ? { ...s, emailVerified: true,
    profile: { ...s.profile, emailVerified: true } } : s))} />;

  return (
    <div className="app">
      <header className="topbar">
        <div className="tb-brand"><Emblem size={38} className="tb-emblem" /><div><b>{t("siteTitle")}</b><small>{t("siteSub")}</small></div></div>
        <div className="tb-right">
          <LangToggle />
          {admin && state.phase === "in" && <button className="btn btn-gold" onClick={() => setModal("admin")}>⚙ <span className="hide-sm">{t("admin")}</span></button>}
          <button className="me" onClick={() => setModal("profile")} title={t("myProfile")}><Avatar user={profile} size={34} /><span className="hide-sm">{name}</span></button>
          <button className="btn btn-ghost-light" onClick={() => signOut()} title={t("signOut")}>⎋ <span className="hide-sm">{t("signOut")}</span></button>
        </div>
      </header>
      {state.phase !== "disabled" && <SectionTabs route={route} showArticles={fullAccess} />}
      {state.phase === "disabled" ? (
        <div className="disabled-box"><h2>{t("disabledTitle")}</h2><p>{t("disabledText")}</p></div>
      ) : route === "audio" ? <AudioTab /> : (route === "articles" && fullAccess) ? <ArticlesTab profile={profile} /> : <Catalog reloadKey={booksKey} profile={profile} />}
      <footer className="site-foot">ॐ · {t("footer")}{BUILD_TIME ? <span className="build-ts"> · Updated {BUILD_TIME}</span> : null}</footer>
      {modal === "profile" && <ProfileModal profile={profile} isPassword={!google} emailVerified={google || !!user.emailVerified || !!state.emailVerified} onClose={() => setModal(null)}
        onVerified={() => setState((s) => (s.user ? { ...s, emailVerified: true, profile: { ...s.profile, emailVerified: true } } : s))}
        onSaved={(f) => setState((s) => ({ ...s, profile: { ...s.profile, ...f } }))} />}
      {modal === "admin" && <AdminModal me={profile} onClose={() => setModal(null)} onBooksChanged={() => setBooksKey((k) => k + 1)} />}
    </div>
  );
}
