import { Worker } from "worker_threads";
import sharp from "sharp";

/**
 * Reads photos as they arrive from phones. sharp can't open iPhone HEIC photos (its prebuilt version leaves
 * the decoder out), so those are turned into JPG first. Browsers other than Safari can't show HEIC either.
 */
export const MAX_PHOTO_MB = 25;
export const MAX_UPLOAD_MB = 150;
export const UNREADABLE = "We couldn't read that photo. It may be damaged. Try taking it again, or save it as a JPG first.";

/** Checked before the upload is read into memory. */
export const uploadTooBig = (req: Request) => Number(req.headers.get("content-length") ?? 0) > MAX_UPLOAD_MB * 1024 * 1024;
export const TOO_BIG = `Those photos add up to more than ${MAX_UPLOAD_MB} MB. Add fewer, or smaller ones.`;

const HEIC_BRANDS = new Set(["heic", "heix", "heim", "heis", "hevc", "hevx"]);

/** Goes by the file's own header, because phones and apps often get the name or type wrong. */
export function isHeic(b: Buffer) {
  if (b.length < 16 || b.toString("latin1", 4, 8) !== "ftyp") return false;
  const end = Math.min(b.readUInt32BE(0), b.length, 128);
  for (let i = 8; i + 4 <= end; i += 4) if (i !== 12 && HEIC_BRANDS.has(b.toString("latin1", i, i + 4))) return true;
  return false;
}

// Decoding takes a second or two of solid work, so it runs off the main thread to keep the site responsive.
const DECODER = `
const { parentPort, workerData } = require("worker_threads");
const heif = require("libheif-js/wasm-bundle");
const [image] = new heif.HeifDecoder().decode(workerData);
if (!image) throw new Error("No image in file");
const width = image.get_width(), height = image.get_height();
image.display({ data: new Uint8ClampedArray(width * height * 4), width, height }, (out) => {
  if (!out) throw new Error("Could not decode");
  parentPort.postMessage({ data: out.data, width, height }, [out.data.buffer]);
});`;

function decodeHeic(input: Buffer) {
  return new Promise<{ data: Uint8ClampedArray; width: number; height: number }>((resolve, reject) => {
    const w = new Worker(DECODER, { eval: true, workerData: new Uint8Array(input) });
    const timer = setTimeout(() => finish(() => reject(new Error("Took too long to read"))), 60_000);
    const finish = (fn: () => void) => { clearTimeout(timer); fn(); void w.terminate(); };
    w.once("message", (m) => finish(() => resolve(m)));
    w.once("error", (e) => finish(() => reject(e)));
    w.once("exit", () => finish(() => reject(new Error("Could not decode"))));
  });
}

/** One at a time: a decoded phone photo can take 50 to 200 MB of memory. */
let queue: Promise<unknown> = Promise.resolve();
function heicToJpeg(input: Buffer): Promise<Buffer> {
  const run = queue.then(async () => {
    const { data, width, height } = await decodeHeic(input);
    // The decoder has already turned the photo the right way up.
    return sharp(Buffer.from(data.buffer, data.byteOffset, data.byteLength), { raw: { width, height, channels: 4 } })
      .removeAlpha().resize(4096, 4096, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 92 }).toBuffer();
  });
  queue = run.catch(() => {});
  return run;
}

/** The photo as something sharp and every browser can open. HEIC becomes JPG; anything else is returned as it is. */
export const toReadable = async (input: Buffer) => (isHeic(input) ? heicToJpeg(input) : input);

/** The photos that can really be opened, in order, with damaged ones left out. */
export async function readablePhotos(inputs: Buffer[]): Promise<Buffer[]> {
  const out: Buffer[] = [];
  for (const input of inputs) {
    try {
      const b = await toReadable(input);
      await sharp(b).stats(); // reads every pixel, so half-uploaded files are caught too
      out.push(b);
    } catch { /* damaged, or not a photo */ }
  }
  return out;
}
