import { useId, type SVGProps } from "react";

const ANTENNA_PATH = "M32 16v4";
const SMILE_PATH = "M28 35c1 1.5 2.4 2.2 4 2.2s3-.7 4-2.2";
const SPARK_PATH = "m50 11 1.2 3.3 3.3 1.2-3.3 1.2L50 20l-1.2-3.3-3.3-1.2 3.3-1.2L50 11Z";

export function createBrandFavicon(primary: string, primaryStrong: string, accent: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64" fill="none"><defs><linearGradient id="brand" x1="7" y1="5" x2="58" y2="59" gradientUnits="userSpaceOnUse"><stop stop-color="${primary}"/><stop offset=".58" stop-color="${primaryStrong}"/><stop offset="1" stop-color="${accent}"/></linearGradient></defs><rect x="3" y="3" width="58" height="58" rx="19" fill="url(#brand)"/><path d="${ANTENNA_PATH}" stroke="#fff" stroke-width="3" stroke-linecap="round"/><circle cx="32" cy="13" r="3" fill="${accent}" stroke="#fff" stroke-width="1.5"/><rect x="14" y="29" width="8" height="12" rx="4" fill="${accent}"/><rect x="42" y="29" width="8" height="12" rx="4" fill="${accent}"/><rect x="18" y="19" width="28" height="29" rx="10" fill="#fff"/><rect x="22" y="25" width="20" height="14" rx="5" fill="#F8FAFC" stroke="${primary}" stroke-opacity=".18"/><circle cx="27.5" cy="30.5" r="1.7" fill="${primaryStrong}"/><circle cx="36.5" cy="30.5" r="1.7" fill="${accent}"/><path d="${SMILE_PATH}" stroke="${primaryStrong}" stroke-width="1.8" stroke-linecap="round"/><path d="${SPARK_PATH}" fill="#fff"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

export default function BrandLogo(props: SVGProps<SVGSVGElement>) {
  const gradientId = `brand-${useId().replace(/:/g, "")}`;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="64"
      height="64"
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      <defs>
        <linearGradient id={gradientId} x1="7" y1="5" x2="58" y2="59" gradientUnits="userSpaceOnUse">
          <stop stopColor="var(--blue)" />
          <stop offset=".58" stopColor="var(--blue-strong)" />
          <stop offset="1" stopColor="var(--accent)" />
        </linearGradient>
      </defs>
      <rect x="3" y="3" width="58" height="58" rx="19" fill={`url(#${gradientId})`} />
      <path d={ANTENNA_PATH} stroke="#fff" strokeWidth="3" strokeLinecap="round" />
      <circle cx="32" cy="13" r="3" fill="var(--accent)" stroke="#fff" strokeWidth="1.5" />
      <rect x="14" y="29" width="8" height="12" rx="4" fill="var(--accent)" />
      <rect x="42" y="29" width="8" height="12" rx="4" fill="var(--accent)" />
      <rect x="18" y="19" width="28" height="29" rx="10" fill="#fff" />
      <rect x="22" y="25" width="20" height="14" rx="5" fill="var(--blue-soft)" stroke="var(--blue)" strokeOpacity=".18" />
      <circle cx="27.5" cy="30.5" r="1.7" fill="var(--blue-strong)" />
      <circle cx="36.5" cy="30.5" r="1.7" fill="var(--accent)" />
      <path d={SMILE_PATH} stroke="var(--blue-strong)" strokeWidth="1.8" strokeLinecap="round" />
      <path d={SPARK_PATH} fill="#fff" />
    </svg>
  );
}
