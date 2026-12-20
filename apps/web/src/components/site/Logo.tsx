/** The Dev Tower mark: a beacon over three floors. */
export function Logo({ size = 26 }: { size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 64 64" style={{ display: "block", flex: "none" }}>
      <rect x="26" y="4" width="12" height="12" rx="3" fill="var(--beacon)" />
      <path d="M19 10h-6M45 10h6" stroke="var(--beacon)" strokeWidth="3" strokeLinecap="round" />
      <rect x="22" y="22" width="20" height="9" rx="2.5" fill="var(--ink)" />
      <rect x="16" y="35" width="32" height="9" rx="2.5" fill="var(--ink)" />
      <rect x="10" y="48" width="44" height="11" rx="2.5" fill="var(--ink)" />
    </svg>
  );
}
