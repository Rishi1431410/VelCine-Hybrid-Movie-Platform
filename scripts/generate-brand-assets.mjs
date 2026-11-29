import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

function crc32(buf) {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[i] = c;
  }
  let crc = -1;
  for (let i = 0; i < buf.length; i++) crc = (crc >>> 8) ^ table[(crc ^ buf[i]) & 0xff];
  return (crc ^ -1) >>> 0;
}

function writeChunk(type, data) {
  const len = data.length;
  const chunk = Buffer.alloc(12 + len);
  chunk.writeUInt32BE(len, 0);
  chunk.write(type, 4, 4, 'ascii');
  data.copy(chunk, 8);
  const typeAndData = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  chunk.writeUInt32BE(crc32(typeAndData), 8 + len);
  return chunk;
}

function makePng(width, height, getPixel) {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6; // RGBA
  const ihdrChunk = writeChunk('IHDR', ihdr);

  const raw = Buffer.alloc((width * 4 + 1) * height);
  let pos = 0;
  for (let y = 0; y < height; y++) {
    raw[pos++] = 0;
    for (let x = 0; x < width; x++) {
      const [r, g, b, a] = getPixel(x, y, width, height);
      raw[pos++] = r;
      raw[pos++] = g;
      raw[pos++] = b;
      raw[pos++] = a;
    }
  }
  const idatData = zlib.deflateSync(raw, { level: 6 });
  return Buffer.concat([sig, ihdrChunk, writeChunk('IDAT', idatData), writeChunk('IEND', Buffer.alloc(0))]);
}

function distToSegment(px, py, x1, y1, x2, y2) {
  const l2 = (x2 - x1) * (x2 - x1) + (y2 - y1) * (y2 - y1);
  if (l2 === 0) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * (x2 - x1) + (py - y1) * (y2 - y1)) / l2));
  return Math.hypot(px - (x1 + t * (x2 - x1)), py - (y1 + t * (y2 - y1)));
}

function pointInPolygon(px, py, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    const intersect = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function distToPolygonEdge(px, py, pts) {
  let min = Infinity;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    min = Math.min(min, distToSegment(px, py, pts[j][0], pts[j][1], pts[i][0], pts[i][1]));
  }
  return min;
}

const OBSIDIAN = [8, 9, 12, 255]; // #08090C
const DARK_STEEL = [24, 29, 41, 255];
const VELVET = [225, 29, 72, 255]; // #E11D48
const RUBY_BRIGHT = [251, 113, 133, 255];
const GOLD = [245, 158, 11, 255]; // #F59E0B
const GOLD_BRIGHT = [254, 240, 138, 255];
const PEARL = [244, 241, 234, 255]; // #F4F1EA
const MUTED = [142, 149, 165, 255]; // #8E95A5
const TRANSPARENT = [0, 0, 0, 0];

// Spearhead / Winged VelCine Vanguard Blade polygons in normalized 0..1 space
const OUTER_BLADE = [
  [0.5, 0.14],
  [0.64, 0.49],
  [0.5, 0.67],
  [0.36, 0.49],
];

const INNER_RUBY_CORE = [
  [0.5, 0.23],
  [0.57, 0.48],
  [0.5, 0.60],
  [0.43, 0.48],
];

const LEFT_WING = [
  [0.21, 0.50],
  [0.45, 0.65],
  [0.5, 0.72],
  [0.38, 0.70],
  [0.26, 0.60],
];

const RIGHT_WING = [
  [0.79, 0.50],
  [0.74, 0.60],
  [0.62, 0.70],
  [0.5, 0.72],
  [0.55, 0.65],
];

const POMMEL = [
  [0.46, 0.72],
  [0.54, 0.72],
  [0.52, 0.84],
  [0.5, 0.87],
  [0.48, 0.84],
];

function blend(c1, c2, t) {
  return [
    Math.round(c1[0] * (1 - t) + c2[0] * t),
    Math.round(c1[1] * (1 - t) + c2[1] * t),
    Math.round(c1[2] * (1 - t) + c2[2] * t),
    Math.round(c1[3] * (1 - t) + c2[3] * t),
  ];
}

function sampleEmblem(nx, ny, hasBg = true, scale = 1.0) {
  const sx = scale === 1.0 ? nx : (nx - 0.5) / scale + 0.5;
  const sy = scale === 1.0 ? ny : (ny - 0.5) / scale + 0.5;
  const baseBg = hasBg ? OBSIDIAN : TRANSPARENT;

  if (sx < 0 || sx > 1 || sy < 0 || sy > 1) return baseBg;

  if (pointInPolygon(sx, sy, INNER_RUBY_CORE)) {
    const edgeDist = distToPolygonEdge(sx, sy, INNER_RUBY_CORE);
    if (edgeDist < 0.008) return GOLD_BRIGHT;
    const spine = Math.abs(sx - 0.5);
    if (spine < 0.006 && sy > 0.27 && sy < 0.57) return RUBY_BRIGHT;
    const grad = Math.max(0, Math.min(1, (sy - 0.23) / 0.37));
    return blend(RUBY_BRIGHT, VELVET, grad);
  }

  if (pointInPolygon(sx, sy, OUTER_BLADE)) {
    const edgeDist = distToPolygonEdge(sx, sy, OUTER_BLADE);
    if (edgeDist < 0.015) {
      const grad = Math.max(0, Math.min(1, (sy - 0.14) / 0.53));
      return blend(GOLD_BRIGHT, GOLD, grad);
    }
    return DARK_STEEL;
  }

  if (pointInPolygon(sx, sy, LEFT_WING) || pointInPolygon(sx, sy, RIGHT_WING)) {
    const pts = sx < 0.5 ? LEFT_WING : RIGHT_WING;
    const edgeDist = distToPolygonEdge(sx, sy, pts);
    if (edgeDist < 0.011) return GOLD;
    const wingCenterDist = distToSegment(sx, sy, sx < 0.5 ? 0.25 : 0.75, 0.55, sx < 0.5 ? 0.42 : 0.58, 0.67);
    if (wingCenterDist < 0.015) return VELVET;
    return DARK_STEEL;
  }

  if (pointInPolygon(sx, sy, POMMEL)) {
    const edgeDist = distToPolygonEdge(sx, sy, POMMEL);
    if (edgeDist < 0.01) return GOLD_BRIGHT;
    return GOLD;
  }

  if (hasBg) {
    const distCenter = Math.hypot(nx - 0.5, ny - 0.47);
    if (distCenter < 0.38) {
      const aura = Math.pow(1 - distCenter / 0.38, 2.2) * 0.22;
      return [
        Math.min(255, Math.round(OBSIDIAN[0] + aura * 220)),
        Math.min(255, Math.round(OBSIDIAN[1] + aura * 70)),
        Math.min(255, Math.round(OBSIDIAN[2] + aura * 45)),
        255,
      ];
    }
  }

  return baseBg;
}

// 5x7 crisp bitmap glyphs for Android TV Banner wordmark ("VELCINE")
const FONT_5X7 = {
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  C: ['01111', '10000', '10000', '10000', '10000', '10000', '01111'],
  I: ['11111', '00100', '00100', '00100', '00100', '00100', '11111'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
};

function renderTvBannerPixel(x, y, w, h) {
  const nx = x / w;
  const ny = y / h;

  // Ambient obsidian studio background + left-side ruby/gold bloom
  let col = [...OBSIDIAN];
  const bloomDist = Math.hypot((x - 76) / 140, (y - 90) / 110);
  if (bloomDist < 1.1) {
    const glow = Math.pow(Math.max(0, 1 - bloomDist / 1.1), 2.1) * 0.25;
    col = [
      Math.min(255, Math.round(col[0] + glow * 210)),
      Math.min(255, Math.round(col[1] + glow * 45)),
      Math.min(255, Math.round(col[2] + glow * 65)),
      255,
    ];
  }

  // Subtle top/bottom hairline accent frame
  if (y === 0 || y === h - 1) return [32, 36, 46, 255];
  if (y >= h - 4 && nx >= 0.08 && nx <= 0.92) {
    return blend(VELVET, GOLD, (nx - 0.08) / 0.84);
  }

  // Vanguard Blade Emblem on left (x: 24..136, y: 34..146)
  if (x >= 20 && x <= 140 && y >= 30 && y <= 150) {
    const ex = (x - 20) / 120;
    const ey = (y - 30) / 120;
    const emb = sampleEmblem(ex, ey, false, 0.92);
    if (emb[3] > 0) return emb;
  }

  // Vertical VELCINE divider accent at x=148
  if (x >= 147 && x <= 148 && y >= 54 && y <= 126) {
    return [48, 54, 68, 255];
  }

  // Crisp scaled bitmap wordmark "VELCINE" (scale = 4px/cell, glyph 5x7 = 20x28, 7 chars * 23px ~ 161px: x=160..305)
  const word = 'VELCINE';
  const cellW = 3;
  const cellH = 4;
  const charStep = 19; // 5*3 + 4 gap
  const wordOriginX = 164;
  const wordOriginY = 66;
  const wordEndY = wordOriginY + 7 * cellH;
  if (y >= wordOriginY && y < wordEndY && x >= wordOriginX) {
    const relX = x - wordOriginX;
    const charIdx = Math.floor(relX / charStep);
    const inCharX = relX % charStep;
    const colIdx = Math.floor(inCharX / cellW);
    const rowIdx = Math.floor((y - wordOriginY) / cellH);
    if (charIdx >= 0 && charIdx < word.length && colIdx < 5 && rowIdx >= 0 && rowIdx < 7) {
      const ch = word[charIdx];
      const bitmap = FONT_5X7[ch];
      if (bitmap && bitmap[rowIdx][colIdx] === '1') {
        return charIdx >= 3 ? VELVET : PEARL;
      }
    }
  }

  // Minimalist gold cinema bar beneath wordmark
  if (y >= 104 && y <= 107 && x >= 164 && x <= 292) {
    const t = (x - 164) / 128;
    return t < 0.35 ? GOLD : MUTED;
  }

  return col;
}

function writeFileEnsureDir(filePath, buf) {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(filePath, buf);
}

export function generateAllAssets() {
  const webAssetsDir = path.resolve(process.cwd(), 'apps/web/assets');
  const androidResDir = path.resolve(process.cwd(), 'apps/web/android/app/src/main/res');

  console.log('[Brand Assets] Generating master PNG assets in:', webAssetsDir);

  const iconOnly = makePng(1024, 1024, (x, y, w, h) => sampleEmblem(x / w, y / h, true, 0.92));
  writeFileEnsureDir(path.join(webAssetsDir, 'icon-only.png'), iconOnly);

  // Android adaptive icon safe-zone scaling (~66% central window inside 108dp canvas)
  const iconForeground = makePng(1024, 1024, (x, y, w, h) => sampleEmblem(x / w, y / h, false, 0.68));
  writeFileEnsureDir(path.join(webAssetsDir, 'icon-foreground.png'), iconForeground);

  const iconBackground = makePng(1024, 1024, () => OBSIDIAN);
  writeFileEnsureDir(path.join(webAssetsDir, 'icon-background.png'), iconBackground);

  const splashMaster = makePng(1024, 1024, (x, y, w, h) => sampleEmblem(x / w, y / h, true, 0.42));
  writeFileEnsureDir(path.join(webAssetsDir, 'splash.png'), splashMaster);
  writeFileEnsureDir(path.join(webAssetsDir, 'splash-dark.png'), splashMaster);

  // Sync Android Launcher Densities directly inside android/app/src/main/res
  const densities = [
    { name: 'ldpi', legacySize: 36, adaptiveSize: 81 },
    { name: 'mdpi', legacySize: 48, adaptiveSize: 108 },
    { name: 'hdpi', legacySize: 72, adaptiveSize: 162 },
    { name: 'xhdpi', legacySize: 96, adaptiveSize: 216 },
    { name: 'xxhdpi', legacySize: 144, adaptiveSize: 324 },
    { name: 'xxxhdpi', legacySize: 192, adaptiveSize: 432 },
  ];

  console.log('[Brand Assets] Generating Android mipmap densities & adaptive icons in:', androidResDir);
  for (const d of densities) {
    const dir = path.join(androidResDir, `mipmap-${d.name}`);
    const sLegacy = d.legacySize;
    const sAdapt = d.adaptiveSize;

    const legacyPng = makePng(sLegacy, sLegacy, (x, y, w, h) => sampleEmblem(x / w, y / h, true, 0.90));
    const roundPng = makePng(sLegacy, sLegacy, (x, y, w, h) => {
      const dist = Math.hypot(x / w - 0.5, y / h - 0.5);
      if (dist > 0.48) return TRANSPARENT;
      return sampleEmblem(x / w, y / h, true, 0.86);
    });
    const fgPng = makePng(sAdapt, sAdapt, (x, y, w, h) => sampleEmblem(x / w, y / h, false, 0.68));
    const bgPng = makePng(sAdapt, sAdapt, () => OBSIDIAN);

    writeFileEnsureDir(path.join(dir, 'ic_launcher.png'), legacyPng);
    writeFileEnsureDir(path.join(dir, 'ic_launcher_round.png'), roundPng);
    writeFileEnsureDir(path.join(dir, 'ic_launcher_foreground.png'), fgPng);
    writeFileEnsureDir(path.join(dir, 'ic_launcher_background.png'), bgPng);
  }

  // Adaptive icon XML pointing directly to mipmaps (safe padding baked cleanly into foreground PNG)
  const adaptiveXml = `<?xml version="1.0" encoding="utf-8"?>\n<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n    <background android:drawable="@mipmap/ic_launcher_background" />\n    <foreground android:drawable="@mipmap/ic_launcher_foreground" />\n</adaptive-icon>\n`;
  writeFileEnsureDir(path.join(androidResDir, 'mipmap-anydpi-v26/ic_launcher.xml'), Buffer.from(adaptiveXml, 'utf8'));
  writeFileEnsureDir(path.join(androidResDir, 'mipmap-anydpi-v26/ic_launcher_round.xml'), Buffer.from(adaptiveXml, 'utf8'));

  // Android TV 320x180 Launcher Banner (xhdpi + default fallback drawable)
  console.log('[Brand Assets] Generating 320x180 Android TV Banner (tv_banner.png)...');
  const tvBanner = makePng(320, 180, renderTvBannerPixel);
  writeFileEnsureDir(path.join(androidResDir, 'drawable-xhdpi/tv_banner.png'), tvBanner);
  writeFileEnsureDir(path.join(androidResDir, 'drawable/tv_banner.png'), tvBanner);

  // Sync compact matching obsidian splash for drawable/splash.png
  const androidSplash = makePng(480, 480, (x, y, w, h) => sampleEmblem(x / w, y / h, true, 0.45));
  writeFileEnsureDir(path.join(androidResDir, 'drawable/splash.png'), androidSplash);
  writeFileEnsureDir(path.join(androidResDir, 'drawable-night/splash.png'), androidSplash);

  console.log('[Brand Assets] All Phone, Tablet, and Android TV graphic assets generated cleanly.');
}

if (process.argv[1] && process.argv[1].endsWith('generate-brand-assets.mjs')) {
  generateAllAssets();
}
