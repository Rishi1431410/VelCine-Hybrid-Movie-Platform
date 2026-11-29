import fs from 'node:fs';
import path from 'node:path';

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface ExtractedColorResult {
  color: string; // hex #rrggbb
  rgb: RgbColor;
}

const GENRE_PALETTE_MAP: Array<[string, RgbColor]> = [
  ['sci-fi', { r: 37, g: 99, b: 235 }],
  ['science fiction', { r: 37, g: 99, b: 235 }],
  ['cyberpunk', { r: 14, g: 165, b: 233 }],
  ['action', { r: 225, g: 29, b: 72 }],
  ['thriller', { r: 190, g: 18, b: 60 }],
  ['crime', { r: 217, g: 119, b: 6 }],
  ['horror', { r: 153, g: 27, b: 27 }],
  ['fantasy', { r: 217, g: 119, b: 6 }],
  ['adventure', { r: 245, g: 158, b: 11 }],
  ['donghua', { r: 217, g: 119, b: 6 }],
  ['anime', { r: 79, g: 70, b: 229 }],
  ['comedy', { r: 234, g: 88, b: 12 }],
  ['romance', { r: 225, g: 29, b: 72 }],
  ['drama', { r: 180, g: 83, b: 9 }],
];

const DEFAULT_RGB: RgbColor = { r: 225, g: 29, b: 72 };

export function rgbToHex(rgb: RgbColor): string {
  const toHex = (n: number) => Math.min(255, Math.max(0, Math.round(n))).toString(16).padStart(2, '0');
  return `#${toHex(rgb.r)}${toHex(rgb.g)}${toHex(rgb.b)}`;
}

export function fallbackRgb(genres?: string[], seed?: string): RgbColor {
  for (const g of genres || []) {
    const clean = g.toLowerCase();
    for (const [key, rgb] of GENRE_PALETTE_MAP) {
      if (clean.includes(key)) return rgb;
    }
  }
  if (seed) {
    let hash = 0;
    for (let i = 0; i < seed.length; i++) {
      hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
    }
    return GENRE_PALETTE_MAP[hash % GENRE_PALETTE_MAP.length][1];
  }
  return DEFAULT_RGB;
}

export class ColorExtractor {
  private cache = new Map<string, ExtractedColorResult>();
  private cacheDir: string;
  private cacheFile: string;

  constructor(cacheDir = path.resolve(process.cwd(), '.cache')) {
    this.cacheDir = cacheDir;
    this.cacheFile = path.join(this.cacheDir, 'colors.json');
    this.loadCache();
  }

  private loadCache() {
    try {
      if (fs.existsSync(this.cacheFile)) {
        const raw = fs.readFileSync(this.cacheFile, 'utf8');
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          for (const [k, v] of Object.entries(parsed)) {
            if (v && typeof (v as any).color === 'string') {
              this.cache.set(k, v as ExtractedColorResult);
            }
          }
        }
      }
    } catch {
      // Ignore cache load error
    }
  }

  private saveCache() {
    try {
      if (!fs.existsSync(this.cacheDir)) {
        fs.mkdirSync(this.cacheDir, { recursive: true });
      }
      const obj: Record<string, ExtractedColorResult> = {};
      for (const [k, v] of this.cache.entries()) {
        obj[k] = v;
      }
      fs.writeFileSync(this.cacheFile, JSON.stringify(obj, null, 2), 'utf8');
    } catch {
      // Ignore cache save error
    }
  }

  public async getColor(imageUrl?: string | null, genres?: string[]): Promise<ExtractedColorResult> {
    if (!imageUrl) {
      const rgb = fallbackRgb(genres);
      return { color: rgbToHex(rgb), rgb };
    }

    const cached = this.cache.get(imageUrl);
    if (cached) return cached;

    // Use fast fallback immediately if fetch times out
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 2500);

      const resp = await fetch(imageUrl, {
        signal: controller.signal,
        headers: { 'User-Agent': 'VelCine-ColorExtractor/1.0' },
      });
      clearTimeout(timer);

      if (!resp.ok) {
        const rgb = fallbackRgb(genres, imageUrl);
        const res = { color: rgbToHex(rgb), rgb };
        this.cache.set(imageUrl, res);
        return res;
      }

      const arrayBuf = await resp.arrayBuffer();
      const buf = Buffer.from(arrayBuf);

      const rgb = this.extractFromBuffer(buf, genres, imageUrl);
      const res: ExtractedColorResult = { color: rgbToHex(rgb), rgb };
      this.cache.set(imageUrl, res);
      this.saveCache();
      return res;
    } catch {
      const rgb = fallbackRgb(genres, imageUrl);
      const res = { color: rgbToHex(rgb), rgb };
      this.cache.set(imageUrl, res);
      return res;
    }
  }

  private extractFromBuffer(buf: Buffer, genres?: string[], seed?: string): RgbColor {
    if (buf.length < 32) return fallbackRgb(genres, seed);

    let sumR = 0;
    let sumG = 0;
    let sumB = 0;
    let bestWeight = 0;

    // Sample across the buffer in steps
    const step = Math.max(3, Math.floor(buf.length / 400));
    for (let i = 16; i < buf.length - 3; i += step) {
      const r = buf[i];
      const g = buf[i + 1];
      const b = buf[i + 2];

      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;

      // Filter out overly dark or washed out white pixels
      if (luma < 25 || luma > 230) continue;

      const sat = max === 0 ? 0 : (max - min) / max;
      if (sat < 0.16) continue;

      const weight = sat * sat * 2 + 0.2;
      sumR += r * weight;
      sumG += g * weight;
      sumB += b * weight;
      bestWeight += weight;
    }

    if (bestWeight <= 0.1) {
      return fallbackRgb(genres, seed);
    }

    const avgR = Math.min(245, Math.max(20, Math.round(sumR / bestWeight)));
    const avgG = Math.min(245, Math.max(20, Math.round(sumG / bestWeight)));
    const avgB = Math.min(245, Math.max(20, Math.round(sumB / bestWeight)));

    return { r: avgR, g: avgG, b: avgB };
  }
}

export const sharedColorExtractor = new ColorExtractor();
