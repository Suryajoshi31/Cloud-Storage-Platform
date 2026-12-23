import React from 'react';

export function Logo({ size = 32, showText = true, subtitle = '' }) {
  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <svg
        width={size}
        height={size}
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0"
      >
        <rect width="40" height="40" rx="11" fill="var(--text-ink)" />
        <path d="M10 15.5L20 10L30 15.5L20 21L10 15.5Z" fill="#D95D39" />
        <path
          d="M10 21.5L20 27L30 21.5"
          stroke="var(--bg-canvas)"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M10 26.5L20 32L30 26.5"
          stroke="var(--bg-canvas)"
          strokeOpacity="0.55"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {showText && (
        <div className="leading-none">
          <div className="text-[16px] font-extrabold tracking-tight flex items-center gap-1">
            <span>Strata</span>
            <span style={{ color: 'var(--accent)' }}>Vault</span>
          </div>
          {subtitle && (
            <div className="text-[10px] font-mono-tech uppercase tracking-widest mt-0.5 text-[var(--text-muted)]">
              {subtitle}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
