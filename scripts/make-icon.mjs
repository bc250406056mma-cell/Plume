/**
 * Renders public/logo.svg into assets/icon.png — the single source the
 * Capacitor asset pipeline (npx @capacitor/assets generate) turns into the
 * PWA icons, the Android launcher mipmap and the Apple touch icon.
 *
 *   node scripts/make-icon.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SIZE = 1024;
// Shield is 28x32 in its own units; 18x keeps it inside the adaptive-icon
// safe zone while still reading at 48px on a launcher.
const SCALE = 18;

const svg = readFileSync(resolve(root, 'public/logo.svg'), 'utf8');
// Everything inside <svg>…</svg> except the root tag itself.
const inner = svg.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');

const canvas = `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}">
  <rect width="${SIZE}" height="${SIZE}" fill="#f3f0e8"/>
  <g transform="translate(${SIZE / 2} ${SIZE / 2}) scale(${SCALE}) translate(-14 -16)">
    ${inner}
  </g>
</svg>`;

await sharp(Buffer.from(canvas)).png().toFile(resolve(root, 'assets/icon.png'));
console.log('assets/icon.png written');
