// Regenerate the web icon set from the launcher art in assets/icon.png,
// so the favicon, PWA manifest and social cards all wear the Tangent mark.
// Run: node scripts/make-web-icons.mjs
import sharp from 'sharp';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = path.join(root, 'assets', 'icon.png');

// PWA manifest sizes (webp keeps the payload small).
const webpSizes = [48, 72, 96, 128, 192, 256, 512];
for (const size of webpSizes) {
  const buffer = await sharp(source)
    .resize(size, size)
    .webp({ quality: 90 })
    .toBuffer();
  const target = path.join(root, 'public', 'icons', `icon-${size}.webp`);
  writeFileSync(target, buffer);
  console.log(`wrote public/icons/icon-${size}.webp`);
}

// Apple touch icon and the social-card image: PNG, because Safari and the
// card scrapers do not reliably read webp.
const pngs = [
  ['apple-touch-icon.png', 180],
  ['icon-512.png', 512],
];
for (const [name, size] of pngs) {
  const buffer = await sharp(source).resize(size, size).png().toBuffer();
  const target = path.join(root, 'public', 'icons', name);
  writeFileSync(target, buffer);
  console.log(`wrote public/icons/${name}`);
}
