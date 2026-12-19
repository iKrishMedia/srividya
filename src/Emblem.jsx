import React from "react";

/** Subtle Śrī Yantra–inspired lotus emblem (inline SVG, turmeric + kumkum). Decorative only. */
export default function Emblem({ size = 40, className = "" }) {
  const petals = Array.from({ length: 8 }, (_, i) => i * 45);
  return (
    <svg className={"emblem " + className} viewBox="0 0 64 64" width={size} height={size} aria-hidden="true" focusable="false">
      <circle cx="32" cy="32" r="30.5" fill="#FFF6D6" stroke="#F5B800" strokeWidth="1.6" />
      <circle cx="32" cy="32" r="26.5" fill="none" stroke="#C41E2A" strokeWidth="0.8" opacity="0.55" />
      {petals.map((a) => (
        <ellipse key={a} cx="32" cy="15.5" rx="4.6" ry="9" fill="#FBD34D" stroke="#B51624" strokeWidth="0.7"
          transform={`rotate(${a} 32 32)`} opacity="0.95" />
      ))}
      <circle cx="32" cy="32" r="13.5" fill="#FFFDF2" stroke="#D99100" strokeWidth="1" />
      <path d="M32 21.5 L41.5 37.5 L22.5 37.5 Z" fill="none" stroke="#9B111E" strokeWidth="1.1" strokeLinejoin="round" />
      <path d="M32 42.5 L22.5 26.5 L41.5 26.5 Z" fill="none" stroke="#9B111E" strokeWidth="1.1" strokeLinejoin="round" />
      <circle cx="32" cy="32" r="1.7" fill="#C41E2A" />
    </svg>
  );
}
