/** The Tangent mark — three tilted capsules in orange, amber and violet.
 *  Colours live in the SVG so the mark reads the same everywhere. */
export default function BrandMark() {
  return (
    <svg
      aria-hidden="true"
      className="brand-mark"
      viewBox="0 0 24 24"
      xmlns="http://www.w3.org/2000/svg"
    >
      <rect
        x="4"
        y="0"
        width="8"
        height="17"
        rx="4"
        transform="rotate(45 8 8.5)"
        fill="#ff6947"
      />
      <rect
        x="11"
        y="4"
        width="8"
        height="17"
        rx="4"
        transform="rotate(45 15 12.5)"
        fill="#ffb649"
      />
      <rect
        x="5"
        y="9"
        width="8"
        height="10"
        rx="4"
        transform="rotate(45 9 14)"
        fill="#6857e5"
      />
    </svg>
  );
}
