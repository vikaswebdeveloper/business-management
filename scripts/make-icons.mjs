// Generates the PWA / app icons: white briefcase-business outline on a 135deg indigo to violet gradient.
import sharp from "sharp";
import fs from "node:fs";

fs.mkdirSync("public/icons", { recursive: true });

// lucide "briefcase-business" paths (24x24 viewBox)
const glyph = (stroke = 1.8) => `
<g fill="none" stroke="#fff" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round">
  <path d="M12 12h.01"/>
  <path d="M16 6V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2"/>
  <path d="M22 13a18.15 18.15 0 0 1-20 0"/>
  <rect width="20" height="14" x="2" y="6" rx="2"/>
</g>`;

function svg(size, radius, padding) {
  const inner = size - padding * 2;
  const scale = inner / 24;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4f46e5"/><stop offset="1" stop-color="#7c3aed"/></linearGradient></defs>
  <rect width="${size}" height="${size}" rx="${radius}" fill="url(#g)"/>
  <g transform="translate(${padding} ${padding}) scale(${scale})">${glyph()}</g>
</svg>`;
}

async function out(file, size, radius, padding) {
  await sharp(Buffer.from(svg(size, radius, padding))).png().toFile(file);
  console.log("wrote", file);
}

await out("public/icons/icon-192.png", 192, 42, 40);
await out("public/icons/icon-512.png", 512, 112, 108);
await out("public/icons/maskable-512.png", 512, 0, 150);
await out("src/app/apple-icon.png", 180, 40, 38);
await out("src/app/icon.png", 64, 14, 14);
