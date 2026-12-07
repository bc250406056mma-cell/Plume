// One-off: renders public/logo.svg into a 1024x1024 app icon (assets/icon.png)
// with Plume's cream background and the feather centered inside Android's
// adaptive-icon safe zone. Run: node scripts/make-icon.mjs
import sharp from 'sharp';
import { readFileSync, mkdirSync } from 'node:fs';

const SIZE = 1024;
const svg = readFileSync('public/logo.svg', 'utf8');
// Scale the 24x24 viewBox up, keeping the feather at ~58% of the canvas so it
// survives the adaptive-icon circular crop.
const inner = Math.round(SIZE * 0.58);
const offset = Math.round((SIZE - inner) / 2);

// Embed the original SVG as a base64 <image> so its stroke attributes are
// preserved exactly, scaled into the adaptive-icon safe zone.
const b64 = Buffer.from(svg).toString('base64');
const layered = Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}">
     <rect width="${SIZE}" height="${SIZE}" fill="#faf9f6"/>
     <image x="${offset}" y="${offset}" width="${inner}" height="${inner}"
            href="data:image/svg+xml;base64,${b64}"/>
   </svg>`,
);

mkdirSync('assets', { recursive: true });
await sharp(layered).png().toFile('assets/icon.png');
console.log('wrote assets/icon.png');
