// Builds web-ready brand assets from the originals in design/source/ into public/brand/.
// Usage: node scripts/build-assets.mjs
import sharp from "sharp";
import fs from "node:fs";

const SRC = "design/source";
const OUT = "public/brand";
fs.mkdirSync(OUT, { recursive: true });

/* ---------------- logo (transparent PNG, dark text → made for light backgrounds) ---------------- */
const logoSrc = `${SRC}/Fahm AI Brain and Book Logo.png`;
const { data, info } = await sharp(logoSrc).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const { width: W, height: H } = info;

/** bounding box of visible pixels within a region */
function bbox(buf, x0 = 0, x1 = W, minAlpha = 12) {
  let minX = W, minY = H, maxX = 0, maxY = 0;
  for (let y = 0; y < H; y++) for (let x = x0; x < x1; x++) {
    if (buf[(y * W + x) * 4 + 3] > minAlpha) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
  }
  return { left: minX, top: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
}

// Dark-mode variant: recolour the near-black wordmark to white and lift the darkest blues so they read on navy.
const dark = Buffer.from(data);
for (let i = 0; i < dark.length; i += 4) {
  const [r, g, b, a] = [dark[i], dark[i + 1], dark[i + 2], dark[i + 3]];
  if (!a) continue;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const sat = max - min;
  const lum = r * 0.299 + g * 0.587 + b * 0.114;
  if (sat < 60 && lum < 60) { dark[i] = 247; dark[i + 1] = 246; dark[i + 2] = 255; }               // "Fahm"
  else if (sat < 80 && lum < 150) { dark[i] = 196; dark[i + 1] = 194; dark[i + 2] = 224; }          // tagline
  else if (lum < 110) { const k = 1.7; dark[i] = Math.min(255, r * k + 20); dark[i + 1] = Math.min(255, g * k + 20); dark[i + 2] = Math.min(255, b * k + 40); } // deep blues/purples
}

const full = bbox(data);
const crop = (buf, box) => sharp(buf, { raw: { width: W, height: H, channels: 4 } }).extract(box);
await crop(data, full).resize({ width: 1000 }).png({ compressionLevel: 9 }).toFile(`${OUT}/logo-light.png`);
await crop(dark, full).resize({ width: 1000 }).png({ compressionLevel: 9 }).toFile(`${OUT}/logo-dark.png`);

// Mark only (brain + book): everything left of the wordmark
const markBox = bbox(data, 0, 530);
await crop(data, markBox).resize({ height: 320 }).png().toFile(`${OUT}/mark.png`);
await crop(dark, markBox).resize({ height: 320 }).png().toFile(`${OUT}/mark-dark.png`);

// App icons: mark centred on a rounded dark-navy tile
async function appIcon(size, file, radius) {
  const pad = Math.round(size * 0.18);
  const mark = await crop(dark, markBox).resize({ width: size - pad * 2, height: size - pad * 2, fit: "inside" }).png().toBuffer();
  const bg = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1B1B35"/><stop offset="1" stop-color="#0E0E24"/></linearGradient></defs><rect width="${size}" height="${size}" rx="${radius}" fill="url(#g)"/></svg>`,
  );
  await sharp(bg).composite([{ input: mark, gravity: "center" }]).png().toFile(file);
}
await appIcon(256, "src/app/icon.png", 56);
await appIcon(180, "src/app/apple-icon.png", 0);
await appIcon(512, `${OUT}/app-icon-512.png`, 112);

/* ---------------- illustrations & icons (cropped from the illustration sheet) ---------------- */
const sheet = `${SRC}/Purple AI Learning Illustration Set.png`;
const art = {
  robot: [20, 20, 360, 385], brain: [395, 85, 360, 310], course: [770, 70, 365, 335], learner: [1150, 80, 370, 335],
  growth: [15, 445, 370, 290], checklist: [410, 440, 350, 295], books: [780, 440, 350, 300], mountain: [1160, 445, 360, 290],
};
const icons = {
  target: [42, 798, 168, 154], calendar: [258, 798, 172, 154], chart: [482, 798, 162, 154], star: [692, 798, 156, 154],
  chat: [898, 798, 168, 154], book: [1118, 798, 182, 154], settings: [1348, 798, 160, 154],
};
for (const [name, [left, top, width, height]] of Object.entries(art)) {
  await sharp(sheet).extract({ left, top, width, height }).resize({ width: 640 }).webp({ quality: 90 }).toFile(`${OUT}/art-${name}.webp`);
}
for (const [name, [left, top, width, height]] of Object.entries(icons)) {
  await sharp(sheet).extract({ left, top, width, height }).resize({ height: 128 }).png().toFile(`${OUT}/icon-${name}.png`);
}

// Round avatar of the robot's face (used for the AI tutor)
const face = await sharp(sheet).extract({ left: 105, top: 150, width: 190, height: 160 }).resize(256, 256, { fit: "cover" }).png().toBuffer();
const mask = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><circle cx="128" cy="128" r="128"/></svg>');
await sharp(face).composite([{ input: mask, blend: "dest-in" }]).png().toFile(`${OUT}/tutor-avatar.png`);

console.log("assets written to", OUT);
