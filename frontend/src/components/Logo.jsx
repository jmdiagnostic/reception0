import React from "react";

export const LOGO_SVG = (
  <svg viewBox="0 0 100 135" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-full">
    <rect x="35" y="0" width="30" height="30" fill="#E91E63" />
    <rect x="0" y="35" width="30" height="30" fill="#333333" />
    <rect x="35" y="35" width="30" height="30" fill="#333333" />
    <rect x="70" y="35" width="30" height="30" fill="#333333" />
    <path d="M0 70 H30 V85 C30 93.2843 23.2843 100 15 100 H0 V70 Z" fill="#333333" />
    <rect x="35" y="70" width="30" height="30" fill="#333333" />
    <path d="M70 70 H100 V100 H85 C76.7157 100 70 93.2843 70 85 V70 Z" fill="#333333" />
    <path d="M35 105 H65 V120 C65 128.284 58.2843 135 50 135 H35 V105 Z" fill="#333333" />
  </svg>
);

// White variant (recolors dark blocks to white so it reads on dark backgrounds)
export const LOGO_SVG_ON_DARK = (
  <svg viewBox="0 0 100 135" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-full">
    <rect x="35" y="0" width="30" height="30" fill="#E91E63" />
    <rect x="0" y="35" width="30" height="30" fill="#ffffff" />
    <rect x="35" y="35" width="30" height="30" fill="#ffffff" />
    <rect x="70" y="35" width="30" height="30" fill="#ffffff" />
    <path d="M0 70 H30 V85 C30 93.2843 23.2843 100 15 100 H0 V70 Z" fill="#ffffff" />
    <rect x="35" y="70" width="30" height="30" fill="#ffffff" />
    <path d="M70 70 H100 V100 H85 C76.7157 100 70 93.2843 70 85 V70 Z" fill="#ffffff" />
    <path d="M35 105 H65 V120 C65 128.284 58.2843 135 50 135 H35 V105 Z" fill="#ffffff" />
  </svg>
);

export default function Logo({ className = "w-8 h-11", onDark = false }) {
  return <div className={className}>{onDark ? LOGO_SVG_ON_DARK : LOGO_SVG}</div>;
}
