/** Icônes vectorielles de la barre latérale sur fond transparent (V0.4.1) : aucun fond blanc ni pastille.
 *  Chaque glyphe est dessiné en blanc pur (#ffffff) / pastel très clair, directement sur le fond #62a6a7. */
interface NavIconDef {
  path: React.ReactNode;
}

const car = (
  <>
    <path d="M3 13.2 4.6 8.4A2 2 0 0 1 6.5 7h11a2 2 0 0 1 1.9 1.4L21 13.2V17a1 1 0 0 1-1 1h-1.6v1.5a.5.5 0 0 1-.5.5h-2.3a.5.5 0 0 1-.5-.5V18H8.9v1.5a.5.5 0 0 1-.5.5H6.1a.5.5 0 0 1-.5-.5V18H4a1 1 0 0 1-1-1v-3.8Z" fill="#ffffff" />
    <path d="M6.1 10.2 7.3 9h9.4l1.2 1.2v1.3H6.1v-1.3Z" fill="#a5f3fc" />
    <circle cx="7.5" cy="15.5" r="1.1" fill="#62a6a7" />
    <circle cx="16.5" cy="15.5" r="1.1" fill="#62a6a7" />
    <rect x="10.8" y="14.6" width="2.4" height="1.1" rx="0.55" fill="#fde68a" />
  </>
);

const gauge = (
  <>
    <path d="M4 15.5a8 8 0 1 1 16 0" fill="none" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" />
    <path d="M12 15.5 15.6 9" stroke="#fbbf24" strokeWidth="2.2" strokeLinecap="round" />
    <circle cx="12" cy="15.5" r="1.6" fill="#fde68a" />
    <path d="M5.2 13h2M8 8.6l1.5 1.2M16 8.6l-1.5 1.2M18.8 13h-2" stroke="#a5f3fc" strokeWidth="1.7" strokeLinecap="round" />
  </>
);

const wrench = (
  <>
    <path d="M14.7 6.3a4.5 4.5 0 0 0-5.9 5.6L3 17.7a2.1 2.1 0 0 0 3 3l5.8-5.8a4.5 4.5 0 0 0 5.6-5.9l-2.9 2.9-2.3-.7-.7-2.3 2.9-2.9Z" fill="#ffffff" />
    <circle cx="16.8" cy="7.2" r="1.5" fill="#fdba74" />
  </>
);

const shieldCheck = (
  <>
    <path d="M12 3 5 5.4v5.1c0 4.6 3 7.9 7 9.5 4-1.6 7-4.9 7-9.5V5.4L12 3Z" fill="#ffffff" />
    <path d="m9 11.8 2.1 2.1 4-4.2" stroke="#62a6a7" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
  </>
);

const fuel = (
  <>
    <path d="M5 20V5.5A1.5 1.5 0 0 1 6.5 4h5A1.5 1.5 0 0 1 13 5.5V20H5Z" fill="#ffffff" />
    <path d="M13 10.5h1.7a1.8 1.8 0 0 1 1.8 1.8V17a1.5 1.5 0 0 0 3 0v-4.6c0-1-.5-1.9-1.3-2.5L16 8.2" fill="none" stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" />
    <rect x="6.8" y="6" width="4.4" height="3.4" rx="0.7" fill="#a5f3fc" />
    <rect x="6.8" y="11" width="4.4" height="4.5" rx="0.7" fill="#fde68a" />
    <path d="M4 20.4h10" stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" />
  </>
);

const alertTriangle = (
  <>
    <path d="M12 4.2 21 19.5H3L12 4.2Z" fill="#ffffff" />
    <path d="M12 10v4.4" stroke="#62a6a7" strokeWidth="2" strokeLinecap="round" />
    <circle cx="12" cy="17" r="1.15" fill="#62a6a7" />
  </>
);

const radar = (
  <>
    <circle cx="12" cy="12" r="8.6" fill="#ffffff" />
    <circle cx="12" cy="12" r="5.2" fill="none" stroke="#62a6a7" strokeWidth="1.3" />
    <path d="M12 12 16.5 6.8" stroke="#62a6a7" strokeWidth="2.1" strokeLinecap="round" />
    <circle cx="15.4" cy="14.6" r="1.7" fill="#fbbf24" />
    <circle cx="12" cy="12" r="1.3" fill="#62a6a7" />
  </>
);

const refresh = (
  <>
    <path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3" fill="none" stroke="#ffffff" strokeWidth="2.4" strokeLinecap="round" />
    <path d="M20.6 3.2v4.4h-4.4" fill="none" stroke="#ffffff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M12 8.4A3.6 3.6 0 1 1 8.4 12" fill="none" stroke="#a5f3fc" strokeWidth="2" strokeLinecap="round" />
  </>
);

const users = (
  <>
    <circle cx="9" cy="8.6" r="3.4" fill="#ffffff" />
    <path d="M3.2 19.4c.7-3.1 3-4.7 5.8-4.7s5.1 1.6 5.8 4.7H3.2Z" fill="#ffffff" />
    <circle cx="16.8" cy="9.4" r="2.7" fill="#a5f3fc" />
    <path d="M15.2 14.9c2.4.2 4.2 1.6 4.9 4.1h-3.4c-.3-1.7-.8-3-1.5-4.1Z" fill="#a5f3fc" />
  </>
);

const building = (
  <>
    <path d="M5 20.5V5.2A1.7 1.7 0 0 1 6.7 3.5h6.1c.9 0 1.7.8 1.7 1.7v15.3" fill="#ffffff" />
    <path d="M14.5 10h3.3a1.7 1.7 0 0 1 1.7 1.7v8.8h-5" fill="#e0f2fe" />
    <path d="M3.8 20.5h16.4" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" />
    <rect x="7.4" y="6.2" width="1.9" height="1.9" rx="0.4" fill="#62a6a7" />
    <rect x="10.7" y="6.2" width="1.9" height="1.9" rx="0.4" fill="#62a6a7" />
    <rect x="7.4" y="9.7" width="1.9" height="1.9" rx="0.4" fill="#62a6a7" />
    <rect x="10.7" y="9.7" width="1.9" height="1.9" rx="0.4" fill="#62a6a7" />
    <rect x="7.4" y="13.2" width="1.9" height="1.9" rx="0.4" fill="#62a6a7" />
    <rect x="10.7" y="13.2" width="1.9" height="1.9" rx="0.4" fill="#62a6a7" />
    <rect x="16.2" y="13" width="1.8" height="1.8" rx="0.4" fill="#62a6a7" />
    <rect x="16.2" y="16.4" width="1.8" height="1.8" rx="0.4" fill="#62a6a7" />
  </>
);

const person = (
  <>
    <circle cx="12" cy="8.2" r="4" fill="#ffffff" />
    <path d="M4.4 20.2c.9-3.9 4-6 7.6-6s6.7 2.1 7.6 6H4.4Z" fill="#ffffff" />
    <circle cx="12" cy="8.2" r="2.1" fill="#62a6a7" />
  </>
);

const grid = (
  <>
    <rect x="4" y="4" width="7" height="7" rx="1.8" fill="#ffffff" />
    <rect x="13" y="4" width="7" height="7" rx="1.8" fill="#fde68a" />
    <rect x="4" y="13" width="7" height="7" rx="1.8" fill="#a5f3fc" />
    <rect x="13" y="13" width="7" height="7" rx="1.8" fill="#ffffff" />
  </>
);

const gear = (
  <>
    <path d="M10.3 4.1a1.7 1.7 0 0 1 3.4 0l.4 2 1.9.8 1.8-1a1.7 1.7 0 0 1 2.4 2.4l-1 1.8.8 1.9 2 .4a1.7 1.7 0 0 1 0 3.4l-2 .4-.8 1.9 1 1.8a1.7 1.7 0 0 1-2.4 2.4l-1.8-1-1.9.8-.4 2a1.7 1.7 0 0 1-3.4 0l-.4-2-1.9-.8-1.8 1a1.7 1.7 0 0 1-2.4-2.4l1-1.8L4 17.9l-2-.4a1.7 1.7 0 0 1 0-3.4l2-.4.8-1.9-1-1.8a1.7 1.7 0 0 1 2.4-2.4l1.8 1 1.9-.8.4-2Z" fill="#ffffff" />
    <circle cx="12" cy="12.2" r="3.2" fill="#62a6a7" />
  </>
);

// eslint-disable-next-line react-refresh/only-export-components -- shared icon registry kept with its component
export const NAV_ICONS: Record<string, NavIconDef> = {
  dashboard: { path: grid },
  parc: { path: car },
  compteur: { path: gauge },
  entretiens: { path: wrench },
  echeances: { path: shieldCheck },
  carburant: { path: fuel },
  conflits: { path: alertTriangle },
  telemetrie: { path: radar },
  alertes: { path: alertTriangle },
  qualite: { path: alertTriangle },
  lom: { path: refresh },
  referentiels: { path: users },
  organisation: { path: building },
  administration: { path: gear },
  profil: { path: person },
};

/** Glyphe SVG blanc/pastel directement sur fond transparent (bg-transparent, sans pastille), sur fond #62a6a7. */
export function NavIcon({ name }: { name: string }) {
  const def = NAV_ICONS[name] ?? NAV_ICONS.dashboard;
  return (
    <span aria-hidden className="inline-flex h-7 w-7 shrink-0 items-center justify-center bg-transparent">
      <svg viewBox="0 0 24 24" width="20" height="20" focusable="false">{def.path}</svg>
    </span>
  );
}
