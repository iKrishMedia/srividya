import React from "react";
import { useLang } from "./i18n.jsx";

// Curated Āyudha (ancient weapons) emblems — gold line-art on temple maroon.
const G = { fill: "none", stroke: "#FDE047", strokeWidth: 2.4, strokeLinecap: "round", strokeLinejoin: "round" };
const F = { fill: "#FDE047", stroke: "none" };

const ART = {
  trishula: (<g>
    <path {...G} d="M32 18v36" />
    <path {...G} d="M19 14c0 11 5 16 13 16s13-5 13-16" />
    <path {...F} d="M32 7l4 9h-8z M19 9l3 7h-6z M45 9l3 7h-6z" />
    <path {...G} d="M27 36h10 M29 54h6" />
    <circle {...F} cx="32" cy="33" r="2.2" />
  </g>),
  chakra: (<g>
    <circle {...G} cx="32" cy="32" r="15" />
    <circle {...G} cx="32" cy="32" r="5" />
    {[0,45,90,135,180,225,270,315].map((a) => <path key={a} {...G} strokeWidth="1.8" d="M32 27v-10" transform={`rotate(${a} 32 32)`} />)}
    {Array.from({ length: 16 }, (_, i) => i * 22.5).map((a) => <path key={"t"+a} {...F} d="M32 9.5l2.2 5h-4.4z" transform={`rotate(${a} 32 32)`} />)}
  </g>),
  vajra: (<g>
    <circle {...F} cx="32" cy="32" r="4" />
    <path {...G} d="M28 32h-3 M36 32h3" />
    <path {...G} d="M32 28c-6-4-8-9-6-16 M32 28c6-4 8-9 6-16 M32 28V9" />
    <path {...G} d="M32 36c-6 4-8 9-6 16 M32 36c6 4 8 9 6 16 M32 36v19" />
    <path {...G} d="M26 25h12 M26 39h12" />
  </g>),
  khadga: (<g>
    <path {...G} d="M32 8c3 4 4 9 4 14v20h-8V22c0-5 1-10 4-14z" />
    <path {...G} d="M32 13v27" strokeWidth="1.4" />
    <path {...G} d="M22 43h20" />
    <path {...G} d="M32 43v8" />
    <circle {...F} cx="32" cy="54" r="2.8" />
  </g>),
  parashu: (<g>
    <path {...G} d="M24 56L40 12" />
    <path {...G} d="M36 22c7-6 14-5 17-1-5 1-8 6-8 12-4-4-7-6-12-6" />
    <path {...F} d="M38 14l3-4 2 5z" />
    <path {...G} d="M24 56l-2 3" />
  </g>),
  dhanus: (<g>
    <path {...G} d="M20 9c14 8 14 38 0 46" />
    <path {...G} strokeWidth="1.4" d="M20 9v46" />
    <path {...G} d="M14 32h34" />
    <path {...F} d="M52 32l-7-4v8z" />
    <path {...G} strokeWidth="1.8" d="M14 32l-3-3 M14 32l-3 3 M18 32l-3-3 M18 32l-3 3" />
  </g>),
  gada: (<g>
    <path {...G} d="M32 30v26" />
    <ellipse {...G} cx="32" cy="20" rx="10" ry="11" />
    <path {...G} strokeWidth="1.6" d="M22.5 17h19 M22.5 23h19 M32 9v22" />
    <path {...F} d="M32 4l2.5 5h-5z" />
    <path {...G} d="M28 47h8 M29 56h6" />
  </g>),
  ankusha: (<g>
    <path {...G} d="M30 18v38" />
    <path {...F} d="M30 6l3.5 12h-7z" />
    <path {...G} d="M30 22c9 0 14 4 14 10 0 4-3 6-6 5" />
    <path {...F} d="M38 37l-4-3 5-2z" />
    <path {...G} d="M26 48h8" />
  </g>),
  pasha: (<g>
    <path {...G} d="M32 34c-11 0-17-6-17-13s7-12 17-12 17 5 17 12-6 13-17 13z" />
    <path {...G} d="M32 34c-3 4-3 8 0 10 3 2 3 6 0 10" />
    <path {...G} d="M28 36l8 4 M36 36l-8 4" />
    <circle {...F} cx="32" cy="56" r="2.4" />
  </g>),
  shakti: (<g>
    <path {...G} d="M32 26v30" />
    <path {...G} d="M32 6c6 6 7 13 0 20-7-7-6-14 0-20z" />
    <path {...G} strokeWidth="1.4" d="M32 10v14" />
    <path {...G} d="M26 30h12" />
    <path {...F} d="M32 56l3 4h-6z" />
  </g>),
};

export const WEAPONS = [
  { id: "trishula", te: "త్రిశూలం", en: "Triśūla" },
  { id: "chakra", te: "సుదర్శన చక్రం", en: "Sudarśana Chakra" },
  { id: "vajra", te: "వజ్రాయుధం", en: "Vajra" },
  { id: "khadga", te: "ఖడ్గం", en: "Khaḍga (Sword)" },
  { id: "parashu", te: "పరశువు", en: "Paraśu (Axe)" },
  { id: "dhanus", te: "ధనుర్బాణం", en: "Dhanus-Bāṇa" },
  { id: "gada", te: "గద", en: "Gadā (Mace)" },
  { id: "ankusha", te: "అంకుశం", en: "Aṅkuśa (Goad)" },
  { id: "pasha", te: "పాశం", en: "Pāśa (Noose)" },
  { id: "shakti", te: "శక్తి ఆయుధం", en: "Śakti (Spear)" },
];

export function WeaponIcon({ id, size = 48 }) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} role="img" aria-label={id} className="weapon-svg">
      <defs>
        <radialGradient id={"wg-" + id} cx="50%" cy="40%" r="65%">
          <stop offset="0%" stopColor="#C41E2A" /><stop offset="100%" stopColor="#6E0A14" />
        </radialGradient>
      </defs>
      <circle cx="32" cy="32" r="31" fill={"url(#wg-" + id + ")"} />
      <circle cx="32" cy="32" r="28.5" fill="none" stroke="#F5B800" strokeWidth="1" opacity="0.7" />
      {ART[id] || ART.trishula}
    </svg>
  );
}

export function Avatar({ user, size = 40 }) {
  const isPhoto = user?.avatarType === "photo" && (user.avatarValue?.startsWith("data:image/") || user.avatarValue?.startsWith("https://"));
  const box = { width: size, height: size, minWidth: size, minHeight: size, aspectRatio: "1 / 1" };
  if (isPhoto) {
    return <img className="avatar-img" src={user.avatarValue} alt="" width={size} height={size} style={{ ...box, objectFit: "cover", objectPosition: "center" }} />;
  }
  return <span className="avatar-weapon" style={box}><WeaponIcon id={user?.avatarValue || "trishula"} size={size} /></span>;
}

/** Center-crops and resizes an image file to a 160×160 JPEG data URL (quality 0.75). */
export function fileToAvatar(file) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith("image/")) return reject(Object.assign(new Error("image-type"), { code: "image-type" }));
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const s = Math.min(img.naturalWidth, img.naturalHeight);
      const c = document.createElement("canvas"); c.width = 160; c.height = 160;
      const ctx = c.getContext("2d");
      ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, 160, 160);
      ctx.drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, 160, 160);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL("image/jpeg", 0.75));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(Object.assign(new Error("image-read"), { code: "image-read" })); };
    img.src = url;
  });
}

export function AvatarPicker({ type, value, onChange }) {
  const { lang, t } = useLang();
  const [err, setErr] = React.useState("");
  const [mode, setMode] = React.useState(type === "photo" ? "photo" : "weapon");
  return (
    <div className="picker">
      <div className="seg" role="tablist">
        <button type="button" className={mode === "weapon" ? "on" : ""} onClick={() => setMode("weapon")}>{t("weaponIcon")}</button>
        <button type="button" className={mode === "photo" ? "on" : ""} onClick={() => setMode("photo")}>{t("uploadPhoto")}</button>
      </div>
      {mode === "weapon" ? (
        <div className="weapon-grid">
          {WEAPONS.map((w) => (
            <button type="button" key={w.id} className={"weapon-opt" + (type === "weapon" && value === w.id ? " sel" : "")}
              onClick={() => onChange("weapon", w.id)} aria-pressed={type === "weapon" && value === w.id}>
              <WeaponIcon id={w.id} size={46} />
              <span className="wte">{lang === "en" ? w.en : w.te}</span>
            </button>
          ))}
        </div>
      ) : (
        <div className="photo-pick">
          {type === "photo" && value ? <img src={value} alt="" className="photo-preview" /> : <div className="photo-empty">160 × 160</div>}
          <label className="btn btn-ghost file-btn">
            {t("chooseImage")}
            <input type="file" accept="image/*" onChange={async (e) => {
              setErr("");
              try { onChange("photo", await fileToAvatar(e.target.files[0])); } catch (x) { setErr(x.code ? t(x.code) : x.message); }
              e.target.value = "";
            }} />
          </label>
          {err && <p className="err">{err}</p>}
        </div>
      )}
    </div>
  );
}
