/** The Plume mark of the Coding Agent edition — a shield tile holding a
 *  quill with a red stem. Fill colors come from CSS (.logo-tile /
 *  .logo-feather / .logo-stem) so light and dark shells can invert it. */
export default function BrandMark() {
  return (
    <svg
      aria-hidden="true"
      className="brand-mark"
      viewBox="0 0 28 32"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        className="logo-tile"
        d="M2 0h24a2 2 0 0 1 2 2v21.2L14 32 0 23.2V2a2 2 0 0 1 2-2Z"
      />
      <path
        className="logo-feather"
        d="M7.1 24.6c1.5-5.4 3.9-9.8 8-14 1.7-1.7 3.7-3 6-3.6-.3 2.3-1.3 4.8-3 7.1l-3.8.5 2.6 1.1a19 19 0 0 1-3.2 3l-3.5-.2 2.4 1.2a22 22 0 0 1-5.5 2.8Z"
      />
      <path className="logo-stem" d="M6.9 24.7c2.7-4.3 6.2-8.1 10.7-11.4" />
    </svg>
  );
}
