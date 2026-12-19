import React from "react";

/** Authentic Sindhoor-red Śrī Yantra line diagram (/sriyantra-sindhoor.png). */
export default function Emblem({ size = 40, className = "" }) {
  return (
    <img
      src="/sriyantra-sindhoor.png"
      alt="Śrī Yantra"
      width={size}
      height={size}
      className={"emblem " + className}
      draggable={false}
    />
  );
}
