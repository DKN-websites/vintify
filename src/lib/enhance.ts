import sharp from "sharp";

/**
 * Makes a listing photo cleaner without misrepresenting the item:
 * - fixes phone rotation (EXIF)
 * - gentle gray-world white balance, capped at ±6% per channel so true colours are kept
 * - mild contrast lift (capped), small brightness and sharpness boost
 * - square 1600x1600 canvas on a neutral background (works on Vinted, eBay and Depop)
 * No retouching of the garment itself, so flaws stay visible.
 *
 * Colour work and resizing run as two separate sharp pipelines, because sharp applies
 * resize before colour operations, which would tint the padding.
 */
export async function enhancePhoto(input: string, output: string) {
  const SIZE = 1600;
  const oriented = await sharp(input).rotate().toColourspace("srgb").removeAlpha().toBuffer();
  const { channels } = await sharp(oriented).stats();
  const [r, g, b] = channels.slice(0, 3).map((c) => c.mean);
  const grey = (r + g + b) / 3;
  const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
  const wb = [r, g, b].map((m) => clamp(grey / Math.max(m, 1), 0.94, 1.06));

  // Contrast: lift flat photos toward a standard deviation of ~60, never more than 15%
  const sd = channels.slice(0, 3).reduce((s, c) => s + c.stdev, 0) / 3;
  const k = clamp(60 / Math.max(sd, 1), 1, 1.15);
  const mul = wb.map((w) => w * k);
  const add = mul.map((_, i) => grey * (1 - k)); // pivot contrast around mean brightness

  const corrected = await sharp(oriented)
    .linear(mul, add)
    .modulate({ brightness: 1.03, saturation: 1.04 })
    .sharpen({ sigma: 0.8 })
    .toBuffer();

  await sharp(corrected)
    .resize(SIZE, SIZE, { fit: "contain", background: { r: 245, g: 245, b: 243 } })
    .jpeg({ quality: 90, mozjpeg: true })
    .toFile(output);
  return { whiteBalance: wb.map((x) => +x.toFixed(3)), contrast: +k.toFixed(3) };
}
