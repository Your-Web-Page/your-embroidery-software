/** The Yes mark: a loop of thread pulled through a needle. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
      <path
        d="M3.8 18.2c0-6.1 4.3-11 9.3-11 3.8 0 6.3 2.7 6.3 5.7 0 2.6-2 4.5-4.4 4.5-2 0-3.5-1.4-3.5-3.3 0-1.7 1.3-3.1 3-3.1"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      <path d="m13.8 13.6 6.8-8.4" stroke="var(--accent)" strokeWidth="1.7" strokeLinecap="round" />
      <circle cx="21.1" cy="4.6" r="1.4" fill="var(--accent)" />
    </svg>
  );
}
