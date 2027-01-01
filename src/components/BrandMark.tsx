interface BrandMarkProps {
  size?: number;
}

export function BrandMark({ size = 32 }: BrandMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="40" height="40" rx="12" fill="#58CC02" />
      <rect y="34" width="40" height="6" rx="3" fill="#46A302" />
      {/* Open book + winding path spark */}
      <path
        d="M9 12.5C9 11.4 9.9 10.5 11 10.5H16.5C18.43 10.5 20 12.07 20 14V28.5C20 27.12 18.88 26 17.5 26H11C9.9 26 9 25.1 9 24V12.5Z"
        fill="#FFFFFF"
      />
      <path
        d="M31 12.5C31 11.4 30.1 10.5 29 10.5H23.5C21.57 10.5 20 12.07 20 14V28.5C20 27.12 21.12 26 22.5 26H29C30.1 26 31 25.1 31 24V12.5Z"
        fill="#E9F9DB"
      />
      <path
        d="M20 14V28.5"
        stroke="#46A302"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M12.5 16H16.5M12.5 20H16.5"
        stroke="#58CC02"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <circle cx="25.5" cy="18" r="2.2" fill="#FFC800" />
    </svg>
  );
}
