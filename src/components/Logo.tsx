export default function Logo({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label="Nexus Fleet" className="shrink-0">
      <rect width="64" height="64" rx="14" fill="#0e2f44" />
      <path d="M10 38l7-13h14l5 8h14a4 4 0 0 1 4 4v5h-6" fill="none" stroke="#62a6a7" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx="20" cy="42" r="5" fill="#ffffff" /><circle cx="44" cy="42" r="5" fill="#ffffff" />
      <path d="M25 42h14" stroke="#62a6a7" strokeWidth="4" strokeLinecap="round" />
      <path d="M46 14a10 10 0 0 1 6 6M46 9a15 15 0 0 1 9 9" fill="none" stroke="#62a6a7" strokeWidth="3" strokeLinecap="round" />
      <circle cx="46" cy="21" r="2.5" fill="#62a6a7" />
    </svg>
  );
}
