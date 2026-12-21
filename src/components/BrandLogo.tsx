interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'splash';
  showWordmark?: boolean;
  className?: string;
}

export function BrandLogo({
  size = 'md',
  showWordmark = true,
  className = '',
}: BrandLogoProps) {
  const iconDim =
    size === 'splash' ? 72 : size === 'lg' ? 48 : size === 'sm' ? 30 : 36;

  return (
    <div className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <svg
        width={iconDim}
        height={iconDim}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <defs>
          <linearGradient id="sj-bg" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#101A33" />
            <stop offset="55%" stopColor="#1E3A8A" />
            <stop offset="100%" stopColor="#8257FF" />
          </linearGradient>
          <linearGradient id="sj-accent" x1="12" y1="16" x2="54" y2="48" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#36D9FF" />
            <stop offset="55%" stopColor="#3978FF" />
            <stop offset="100%" stopColor="#A78BFA" />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="60" height="60" rx="16" fill="url(#sj-bg)" />
        <rect
          x="2.75"
          y="2.75"
          width="58.5"
          height="58.5"
          rx="15.25"
          stroke="url(#sj-accent)"
          strokeOpacity="0.45"
          strokeWidth="1.5"
        />
        {/* Subtle telephone arc */}
        <path
          d="M17 44C23.5 51.5 40.5 51.5 47 44"
          stroke="#36D9FF"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeOpacity="0.7"
        />
        {/* Stylized SJ monogram */}
        <text
          x="13"
          y="37"
          fill="#F6F8FF"
          fontFamily="Plus Jakarta Sans, system-ui, sans-serif"
          fontWeight="800"
          fontSize="22"
          letterSpacing="-1.2"
        >
          SJ
        </text>
        {/* AI voice waveform bars on right */}
        <rect x="40" y="24" width="3" height="10" rx="1.5" fill="#36D9FF" />
        <rect x="45.5" y="19" width="3" height="20" rx="1.5" fill="#3978FF" />
        <rect x="51" y="25" width="3" height="8" rx="1.5" fill="#A78BFA" />
      </svg>

      {showWordmark && (
        <span className="font-display font-bold tracking-tight whitespace-nowrap shrink-0 text-[var(--text-primary)] text-base leading-none">
          SJ Call AI
        </span>
      )}
    </div>
  );
}
