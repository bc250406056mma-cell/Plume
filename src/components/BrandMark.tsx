/** The Plume mark — one solid coral feather. One shape stays clear at
 *  16px, where the old three-capsule mark merged into a blur. The shaft
 *  uses currentColor so it inverts with the sidebar text colour. */
export default function BrandMark() {
  return (
    <svg
      aria-hidden="true"
      className="brand-mark"
      viewBox="0 0 64 64"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        fill="#ff5e3a"
        d="M50 7C57 18 55 34 44 44C35 52 22 55 11 56C13 45 19 31 28 21C35 13 43 9 50 7Z"
      />
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="3.4"
        strokeLinecap="round"
        d="M15 52C24 38 36 25 48 13M27 41l7-1M34 32l7-1M40 24l6-2"
      />
    </svg>
  );
}
