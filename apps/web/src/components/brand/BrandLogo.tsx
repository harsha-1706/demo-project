interface BrandLogoProps {
  className?: string;
}

/**
 * Custom geometric TrafficPulse mobility emblem:
 * four-way intersection frame with an active orange corridor pulse wave.
 */
export function BrandLogo({ className = "h-9 w-9" }: BrandLogoProps) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      <rect
        x="1"
        y="1"
        width="34"
        height="34"
        rx="8"
        fill="#262626"
        stroke="#3A3A3A"
        strokeWidth="1.5"
      />
      <path
        d="M18 6V12M18 24V30M6 18H10M26 18H30"
        stroke="#525252"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
      <path
        d="M8 18H12.5L15.25 11.5L19.5 24.5L22.75 15.5L24.75 18H28"
        stroke="#FF6B00"
        strokeWidth="2.25"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="28" cy="18" r="2" fill="#FFFFFF" />
    </svg>
  );
}

interface BrandWordmarkProps {
  tone?: "dark" | "light";
  subtitle?: string;
}

export function BrandWordmark({
  tone = "dark",
  subtitle = "Urban Mobility Intelligence",
}: BrandWordmarkProps) {
  const primaryColor = tone === "dark" ? "text-white" : "text-[#111827]";
  const accentColor = tone === "dark" ? "text-[#FF6B00]" : "text-[#C2410C]";

  return (
    <div className="min-w-0">
      <div className="flex items-baseline text-base font-bold tracking-tight">
        <span className={primaryColor}>Traffic</span>
        <span className={accentColor}>Pulse</span>
      </div>
      {subtitle ? (
        <div className="truncate text-xs text-[#94A3B8]">{subtitle}</div>
      ) : null}
    </div>
  );
}
