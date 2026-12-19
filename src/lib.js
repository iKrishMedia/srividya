import { initializeApp } from "firebase/app";
import {
  getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult,
  signInWithEmailAndPassword, createUserWithEmailAndPassword,
  sendPasswordResetEmail, signOut as fbSignOut, onAuthStateChanged, setPersistence, browserLocalPersistence,
  updatePassword, EmailAuthProvider, reauthenticateWithCredential, sendEmailVerification, reload,
} from "firebase/auth";
import { getFirestore, doc, getDoc, setDoc, updateDoc, deleteDoc, collection, getDocs, query, orderBy } from "firebase/firestore";
import { firebaseConfig } from "./firebaseConfig.js";
import { tr, getLang } from "./i18n.jsx";

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
setPersistence(auth, browserLocalPersistence).catch(() => {});

export const OWNER_EMAIL = "ikrishmedia@gmail.com";
/** Books every new Ancient Sishya starts with: 24 = Paraśurāma Kalpasūtra, 01 = A Jewel from my Mother's Crown. */
export const DEFAULT_SISHYA_BOOKS = ["24", "01"];
export const ROLES = {
  admin: { te: "నిర్వాహకులు", en: "Admin" },
  tantric_guru: { te: "పురాతన గురు", en: "Ancient Guru" },
  tantric_sishya: { te: "పురాతన శిష్య", en: "Ancient Sishya" },
};
/** Optional gender: "" (not specified) | "male" | "female". */
export const normGender = (g) => (g === 'male' || g === 'female' ? g : '');
export const hasFullAccess = (role) => role === "admin" || role === "tantric_guru";
export const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
export const GMAIL_ONLY_MSG = "Social login is allowed only for Gmail (@gmail.com) accounts. Please use a @gmail.com address or create an account with email and password.";
const now = () => new Date().toISOString();
const ref = (email) => doc(db, "user_access", email.toLowerCase());
const providerOf = (u) => (u.providerData.some((p) => p.providerId === "google.com") ? "google" : "password");
export const isOwner = (u) => !!u && u.email?.toLowerCase() === OWNER_EMAIL && u.emailVerified && providerOf(u) === "google";

export function friendlyError(e) {
  const c = e?.code || "";
  const known = [
    "auth/invalid-credential", "auth/wrong-password", "auth/user-not-found", "auth/email-already-in-use", "auth/weak-password",
    "auth/invalid-email", "auth/too-many-requests", "auth/popup-closed-by-user", "auth/popup-blocked", "auth/requires-recent-login",
    "permission-denied", "gmail-only", "user-exists", "image-type", "image-read",
  ];
  if (known.includes(c)) return tr(c);
  return e?.message || String(e);
}

/** Loads (and for Google users, creates/syncs) the user_access profile for a Firebase user. */
export async function loadProfile(user) {
  const email = user.email.toLowerCase();
  const provider = providerOf(user);
  let snap = await getDoc(ref(email));
  // a fresh email/password registration writes its own profile right after sign-up; give it a moment
  for (let i = 0; !snap.exists() && provider === "password" && i < 12; i++) {
    await new Promise((r) => setTimeout(r, 400));
    snap = await getDoc(ref(email));
  }
  if (!snap.exists()) {
    const [first, ...rest] = (user.displayName || "").split(" ");
    const rec = {
      email, firstName: first || email.split("@")[0], lastName: rest.join(" "), mobile: "", gender: "",
      role: isOwner(user) ? "admin" : "tantric_sishya", active: true, authProvider: provider,
      ...(isOwner(user) ? {} : { allowedBooks: DEFAULT_SISHYA_BOOKS }),
      avatarType: "weapon", avatarValue: "trishula", createdAt: now(), lastLoginAt: now(),
      emailVerified: Boolean(user.emailVerified),
    };
    await setDoc(ref(email), rec);
    return rec;
  }
  let d = snap.data();
  if (isOwner(user) && (d.role !== "admin" || !d.active)) {
    d = { ...d, role: "admin", active: true };
    await setDoc(ref(email), d);
  }
  updateDoc(ref(email), { lastLoginAt: now() }).catch(() => {});
  // keep the stored Verified Email status in sync with Firebase Auth (Google sign-ins are verified automatically)
  if (Boolean(d.emailVerified) !== Boolean(user.emailVerified)) {
    const v = Boolean(user.emailVerified);
    try {
      if (v) await user.getIdToken(true); // rules check the token's email_verified claim
      await updateDoc(ref(email), { emailVerified: v });
      d = { ...d, emailVerified: v };
    } catch { /* non-fatal: status sync retried on next sign-in */ }
  }
  if (d.email === OWNER_EMAIL && !isOwner(user)) d = { ...d, role: "tantric_sishya", allowedBooks: DEFAULT_SISHYA_BOOKS }; // owner admin only via verified Google
  return d;
}

// ---- favorites (per user, synced across devices via user_access/{email}.favorites) ----
/** Clean list of book ids: strings only, unique, max 500. */
export function cleanFavorites(v) {
  if (!Array.isArray(v)) return [];
  const out = [];
  for (const x of v) { if (typeof x !== "string" && typeof x !== "number") continue; const s = String(x); if (s && s.length <= 40 && !out.includes(s)) out.push(s); }
  return out.slice(0, 500);
}
const favKey = (email) => "tantra_favorites_" + String(email || "").toLowerCase();
/** Returns { ids, pending } from localStorage, or null if nothing stored. */
export function readLocalFavorites(email) {
  try {
    const raw = localStorage.getItem(favKey(email));
    if (!raw) return null;
    const o = JSON.parse(raw);
    if (Array.isArray(o)) return { ids: cleanFavorites(o), pending: false };
    return { ids: cleanFavorites(o && o.ids), pending: !!(o && o.pending) };
  } catch { return null; }
}
export function writeLocalFavorites(email, ids, pending) {
  try { localStorage.setItem(favKey(email), JSON.stringify({ ids: cleanFavorites(ids), pending: !!pending, at: Date.now() })); } catch { /* storage unavailable */ }
}
/** Saves the favorites list on the user's own user_access document (rules allow only favorites + updatedAt). */
export async function saveFavorites(email, ids) {
  await updateDoc(ref(email), { favorites: cleanFavorites(ids), updatedAt: now() });
}
/** Reads the latest favorites from Firestore (null when the doc is missing). */
export async function fetchFavorites(email) {
  const snap = await getDoc(ref(email));
  if (!snap.exists()) return null;
  const d = snap.data();
  return "favorites" in d ? cleanFavorites(d.favorites) : [];
}

export function watchAuth(cb) { return onAuthStateChanged(auth, cb); }

const isMobileBrowser = () =>
  typeof navigator !== "undefined" && /iPhone|iPad|iPod|Android|CriOS|FxiOS/i.test(navigator.userAgent);

export async function completeGoogleRedirect() {
  const cred = await getRedirectResult(auth);
  if (!cred?.user) return null;
  if (!cred.user.email?.toLowerCase().endsWith("@gmail.com")) {
    await fbSignOut(auth);
    const err = new Error(GMAIL_ONLY_MSG); err.code = "gmail-only"; throw err;
  }
  return cred.user;
}

export async function googleSignIn() {
  const p = new GoogleAuthProvider();
  p.setCustomParameters({ prompt: "select_account" });
  if (isMobileBrowser()) {
    await signInWithRedirect(auth, p);
    return null;
  }
  try {
    const cred = await signInWithPopup(auth, p);
    if (!cred.user.email?.toLowerCase().endsWith("@gmail.com")) {
      await fbSignOut(auth);
      const err = new Error(GMAIL_ONLY_MSG); err.code = "gmail-only"; throw err;
    }
    return cred.user;
  } catch (e) {
    if (e?.code === "auth/popup-blocked" || e?.code === "auth/operation-not-supported-in-this-environment") {
      await signInWithRedirect(auth, p);
      return null;
    }
    throw e;
  }
}

export async function emailSignIn(email, password) {
  return (await signInWithEmailAndPassword(auth, email.trim().toLowerCase(), password)).user;
}

export async function registerWithEmail(f) {
  const email = f.email.trim().toLowerCase();
  const cred = await createUserWithEmailAndPassword(auth, email, f.password);
  const pre = await getDoc(ref(email));
  if (pre.exists()) { // pre-authorized by an admin: fill in the person's own profile fields
    await updateDoc(ref(email), {
      firstName: f.firstName.trim(), lastName: f.lastName.trim(), mobile: f.mobile.trim(), authProvider: "password",
      // keep an admin-set gender if the person left it unspecified
      ...(normGender(f.gender) ? { gender: normGender(f.gender) } : {}),
      avatarType: f.avatarType, avatarValue: f.avatarValue, lastLoginAt: now(),
      emailVerified: Boolean(cred.user.emailVerified),
    });
    const sentPre = await sendVerificationQuietly(cred.user);
    try { cred.user.verificationSent = sentPre; } catch { /* ignore */ }
    return cred.user;
  }
  await setDoc(ref(email), {
    email, firstName: f.firstName.trim(), lastName: f.lastName.trim(), mobile: f.mobile.trim(), gender: normGender(f.gender),
    role: "tantric_sishya", allowedBooks: DEFAULT_SISHYA_BOOKS, active: true, authProvider: "password",
    avatarType: f.avatarType, avatarValue: f.avatarValue, createdAt: now(), lastLoginAt: now(),
    emailVerified: false,
  });
  const sent = await sendVerificationQuietly(cred.user);
  try { cred.user.verificationSent = sent; } catch { /* ignore */ }
  return cred.user;
}

// ---- email verification (free Firebase Auth feature) ----
const verifySettings = () => ({ url: window.location.origin });
/** Verification emails use Firebase's built-in localized template in the user's selected UI language (Telugu / English). */
const applyMailLang = () => { auth.languageCode = getLang() === "en" ? "en" : "te"; };
async function sendVerificationQuietly(user) {
  try { applyMailLang(); await sendEmailVerification(user, verifySettings()); return true; }
  catch (e) { console.warn("verification email not sent:", e?.code || e); return false; }
}
/** Sends (again) the verification link to the signed-in user's email. */
export async function resendVerificationEmail() {
  const u = auth.currentUser;
  if (!u) throw new Error("Not signed in");
  applyMailLang();
  await sendEmailVerification(u, verifySettings());
}
/** Reloads the signed-in user; if now verified, refreshes the ID token and stores emailVerified on user_access/{email}. */
export async function refreshEmailVerification() {
  const u = auth.currentUser;
  if (!u || !u.email) return false;
  await reload(u);
  const cur = auth.currentUser;
  const verified = Boolean(cur.emailVerified);
  if (verified) await cur.getIdToken(true);
  try { await updateDoc(ref(cur.email), { emailVerified: verified }); } catch { /* non-fatal */ }
  return verified;
}
/** Admin table: verified if stored true, or a Google account (Google verifies the email). Absent/false on password accounts = unverified. */
export function isDocEmailVerified(d) {
  if (!d) return false;
  if (d.emailVerified === true) return true;
  if (d.authProvider === "google") return true;
  if ((d.id || d.email || "").toLowerCase() === OWNER_EMAIL) return true;
  return false;
}

export const resetPassword = (email) => sendPasswordResetEmail(auth, email.trim().toLowerCase());
export const signOut = () => fbSignOut(auth);

export async function updateMyProfile(email, fields) {
  const patch = { ...fields };
  if ("gender" in patch) patch.gender = normGender(patch.gender);
  await updateDoc(ref(email), { ...patch, updatedAt: now() });
}
export async function changeMyPassword(currentPassword, newPassword) {
  const u = auth.currentUser;
  await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email, currentPassword));
  await updatePassword(u, newPassword);
}

// ---- admin ----
export async function listUsers() {
  const snap = await getDocs(collection(db, "user_access"));
  return snap.docs.map((d) => ({ ...d.data(), id: d.id })).sort((a, b) =>
    (a.role === "admin" ? 0 : 1) - (b.role === "admin" ? 0 : 1) || a.id.localeCompare(b.id));
}
/** Pre-authorizes a profile; the person then registers with this email (or uses Google for Gmail). */
export async function adminAddUser(f) {
  const email = f.email.trim().toLowerCase();
  if ((await getDoc(ref(email))).exists()) throw Object.assign(new Error("user-exists"), { code: "user-exists" });
  await setDoc(ref(email), {
    email, firstName: f.firstName.trim(), lastName: f.lastName.trim(), mobile: f.mobile.trim(), gender: normGender(f.gender),
    role: f.role, active: true, authProvider: email.endsWith("@gmail.com") ? "google" : "password",
    ...(f.role === "tantric_sishya" ? { allowedBooks: DEFAULT_SISHYA_BOOKS } : {}),
    avatarType: "weapon", avatarValue: "trishula", createdAt: now(),
  });
}
export async function adminUpdate(email, fields) {
  const cur = (await getDoc(ref(email))).data();
  const patch = { ...fields };
  if ("gender" in patch) patch.gender = normGender(patch.gender);
  await setDoc(ref(email), { ...cur, ...patch, updatedAt: now() });
}
export const adminDelete = (email) => deleteDoc(ref(email));
export const adminSendReset = (email) => sendPasswordResetEmail(auth, email);

// ---- books catalog (Firestore "books"; readable only by signed-in active members) ----
export const CATEGORIES = {
  shakti: "శక్తి & మహావిద్యా పురాతన గ్రంథాలు",
  kaula: "శ్రీవిద్య & పురాతన గ్రంథాలు",
  yoga: "యోగ, ఉపాసన & సాధనా మార్గదర్శకాలు",
  other: "మంత్ర & ఇతర గ్రంథాలు",
};
/**
 * Loads the books this person may open. Admins and Gurus list the whole collection;
 * a Sishya fetches only the exact book documents in their own allowedBooks.
 */
export async function listBooks({ includeInactive = false, profile = null } = {}) {
  let all;
  if (!profile || hasFullAccess(profile.role)) {
    const snap = await getDocs(query(collection(db, "books"), orderBy("order")));
    all = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
  } else {
    const ids = Array.isArray(profile.allowedBooks) ? profile.allowedBooks : DEFAULT_SISHYA_BOOKS;
    const got = await Promise.allSettled(ids.map((id) => getDoc(doc(db, "books", id))));
    all = got.filter((r) => r.status === "fulfilled" && r.value.exists()).map((r) => ({ ...r.value.data(), id: r.value.id }))
      .sort((a, b) => (a.order || 0) - (b.order || 0));
  }
  return includeInactive ? all : all.filter((b) => b.active !== false);
}
export async function adminSetAllowedBooks(email, allowedBooks) {
  await updateDoc(ref(email), { allowedBooks, updatedAt: now() });
}
export function driveIdFrom(link) {
  const m = (link || "").match(/(?:\/d\/|[?&]id=)([\w-]{20,})/);
  return m ? m[1] : "";
}
/** Normalizes any pasted Drive file link to the short "open?id=" form, on the same Drive origin. */
function shortDriveLink(link, fileId) {
  try { return new URL(link).origin + "/open?id=" + fileId; } catch { return link || ""; }
}
export async function saveBook(id, fields) {
  const fileId = driveIdFrom(fields.driveShortLink) || fields.driveFileId || "";
  await setDoc(doc(db, "books", id), {
    ...fields, id, driveFileId: fileId,
    driveShortLink: fileId ? shortDriveLink(fields.driveShortLink, fileId) : (fields.driveShortLink || ""),
    size: fields.sizeMB ? fields.sizeMB + " MB" : (fields.size || ""),
    author: [fields.authorLabel, fields.authorTe].filter(Boolean).join(": ") + (fields.authorEn ? " · " + fields.authorEn : ""),
    categoryLabel: CATEGORIES[fields.category] || "",
    updatedAt: now(),
  }, { merge: true });
}
export async function nextBookId() {
  const books = await listBooks({ includeInactive: true });
  const max = books.reduce((m, b) => Math.max(m, Number(b.order) || 0), 0);
  return { id: String(max + 1).padStart(2, "0"), order: max + 1 };
}
