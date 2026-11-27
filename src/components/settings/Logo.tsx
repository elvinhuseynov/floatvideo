/** Inline brand mark (mirrors assets/icon.svg). */
export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="fv-logo-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#7c5cff" />
          <stop offset="1" stopColor="#ff4f8b" />
        </linearGradient>
      </defs>
      <rect x="16" y="16" width="480" height="480" rx="112" fill="url(#fv-logo-bg)" />
      <rect
        x="88"
        y="128"
        width="336"
        height="240"
        rx="36"
        fill="none"
        stroke="#fff"
        strokeWidth="32"
      />
      <rect x="248" y="248" width="200" height="140" rx="26" fill="#fff" />
      <path d="M300 290 L300 346 L350 318 Z" fill="#7c5cff" />
    </svg>
  );
}
