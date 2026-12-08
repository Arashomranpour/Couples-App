// Renders the favicon SVG into the PNG icons the PWA needs. Run once: npm run icons
import sharp from 'sharp';
import { readFile } from 'node:fs/promises';

const svg = await readFile(new URL('../web/public/favicon.svg', import.meta.url));
const out = (n) => new URL(`../web/public/${n}`, import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
for (const [name, size] of [['icon-192.png', 192], ['icon-512.png', 512], ['apple-touch-icon.png', 180]]) {
  await sharp(svg).resize(size, size).png().toFile(decodeURIComponent(out(name)));
  console.log('wrote', name);
}
