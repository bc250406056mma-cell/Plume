// Draw the Plume launcher icon from the feather mark: one solid coral
// feather on a dark ink tile. Full-bleed tile (no cream margin), mark
// big in the frame — one bold shape reads at 16px, three did not.
// Run: node scripts/make-icon.mjs
import sharp from 'sharp';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const INK = '#25241f';
const CREAM = '#f4f1ea';
const CORAL = '#ff5e3a';
const CUT = '#25241f'; // shaft colour cut into the feather

// The feather at 64-unit scale, placed into the 1024 canvas. `scale`
// shrinks it for the adaptive foreground safe zone.
const feather = (scale) => `
  <g transform="translate(512 512) scale(${scale}) translate(-32 -32)">
    <path d="M50 7C57 18 55 34 44 44C35 52 22 55 11 56C13 45 19 31 28 21C35 13 43 9 50 7Z" fill="${CORAL}" />
    <path d="M15 52C24 38 36 25 48 13" fill="none" stroke="${CUT}" stroke-width="3.4" stroke-linecap="round" />
    <path d="M27 41l7-1M34 32l7-1M40 24l6-2" fill="none" stroke="${CUT}" stroke-width="3" stroke-linecap="round" />
  </g>`;

const svg = (body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">${body}</svg>`;

// Full launcher art: dark ink tile edge to edge, feather at 78% fill.
const icon = svg(`
  <rect width="1024" height="1024" fill="${INK}" />
  ${feather(12.5)}`);

// Adaptive foreground: transparent, feather inside the 66% safe zone.
// Shaft line uses ink so it cuts against the coral on any backdrop.
const foreground = svg(`
  <g transform="translate(512 512) scale(0.72) translate(-512 -512)">
    ${feather(9.5)}
  </g>`);

// Adaptive background: flat ink, matches the tile.
const background = svg(`<rect width="1024" height="1024" fill="${INK}" />`);

const files = [
  ['assets/icon.png', icon],
  ['assets/icon-foreground.png', foreground],
  ['assets/icon-background.png', background],
];

for (const [file, source] of files) {
  const target = path.join(root, file);
  const buffer = await sharp(Buffer.from(source)).png().toBuffer();
  writeFileSync(target, buffer);
  console.log(`wrote ${file}`);
}
