export function BrandLogo({ size = 36 }: { size?: number }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      width={size}
      height={size}
      fill="none"
      className="shrink-0"
      aria-label="TailLens Logo"
    >
      <defs>
        <linearGradient id="tl-bg" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0F2922" />
          <stop offset="100%" stopColor="#091922" />
        </linearGradient>
        <linearGradient id="tl-curve" x1="8" y1="18" x2="56" y2="45" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#EB5B3C" />
          <stop offset="32%" stopColor="#F59E0B" />
          <stop offset="56%" stopColor="#00B386" />
          <stop offset="100%" stopColor="#00B386" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="60" height="60" rx="16" fill="url(#tl-bg)" stroke="#00B386" strokeOpacity="0.38" strokeWidth="1.5" />
      <path d="M9 45 C14 45 18 43 22 38 L22 45 Z" fill="#EB5B3C" fillOpacity="0.45" />
      <line x1="8" y1="45" x2="56" y2="45" stroke="#64748B" strokeWidth="1.5" strokeLinecap="round" />
      <path
        d="M9 45 C16 45 20 42 25 32 C29 24 31.5 17 36 17 C40.5 17 43 24 47 32 C50.5 39 52.5 45 55 45"
        stroke="url(#tl-curve)"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="21" cy="39" r="9.2" stroke="#F8FAFC" strokeWidth="2.2" fill="#EB5B3C" fillOpacity="0.12" />
      <circle cx="21" cy="39" r="2.2" fill="#EB5B3C" />
      <line x1="14.5" y1="45.5" x2="10" y2="51" stroke="#F8FAFC" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  )
}
