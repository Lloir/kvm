import React from "react";

// Neutral product mark: a monitor with a power dot, plus an optional wordmark.
// Uses currentColor so it follows the surrounding text colour in light and dark themes.
export function BrandMark({ size = 22 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="2.5" y="4" width="19" height="12.5" rx="2.2" />
      <path d="M8.5 20.5h7M12 16.5v4" />
      <circle cx="12" cy="10.25" r="1.7" fill="currentColor" stroke="none" />
    </svg>
  );
}

export default function Brand({
  size = 22,
  wordmark = true,
  className = "",
}: {
  size?: number;
  wordmark?: boolean;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-2 font-bold tracking-tight text-slate-900 dark:text-white ${className}`}
      style={{ fontSize: Math.round(size * 0.82) }}
    >
      <BrandMark size={size} />
      {wordmark && <span>PicoKVM</span>}
    </span>
  );
}
