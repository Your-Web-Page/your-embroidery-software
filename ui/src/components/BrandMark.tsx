/** The Yes mark: a loop of thread pulled through a needle. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="yes-brand-thread" x1="2" y1="20" x2="22" y2="3" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="var(--accent)" />
          <stop offset="0.55" stopColor="var(--accent)" />
          <stop offset="1" stopColor="var(--accent-2)" />
        </linearGradient>
      </defs>
      {/* a running stitch under the loop, so the mark reads as thread before it reads as a letter */}
      <path d="M3.5 21.2h2.2M7.4 21.2h2.2M11.3 21.2h2.2" stroke="var(--accent-3)" strokeWidth="1.4" strokeLinecap="round" opacity="0.85" />
      <path
        d="M3.8 17.6c0-6.1 4.3-11 9.3-11 3.8 0 6.3 2.7 6.3 5.7 0 2.6-2 4.5-4.4 4.5-2 0-3.5-1.4-3.5-3.3 0-1.7 1.3-3.1 3-3.1"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path d="m13.8 13.1 6.8-8.4" stroke="url(#yes-brand-thread)" strokeWidth="1.9" strokeLinecap="round" />
      <circle cx="21.1" cy="4.1" r="1.5" fill="var(--accent-2)" />
    </svg>
  );
}
