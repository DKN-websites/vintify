// Packs extension/ into public/vintify-extension.zip (no dependencies), so the app can offer it for download.
import fs from "fs";
import path from "path";
import zlib from "zlib";

const SRC = "extension", OUT = "public/vintify-extension.zip";
const { version } = JSON.parse(fs.readFileSync(`${SRC}/manifest.json`, "utf8"));
if (!fs.readFileSync("src/lib/extension-version.ts", "utf8").includes(`EXTENSION_VERSION = "${version}"`))
  throw new Error(`extension/manifest.json is ${version}: set the same EXTENSION_VERSION in src/lib/extension-version.ts`);
const files = [];
(function walk(dir) {
  for (const f of fs.readdirSync(dir).sort()) {
    const p = path.join(dir, f);
    fs.statSync(p).isDirectory() ? walk(p) : files.push(p);
  }
})(SRC);

const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (b) => { let c = 0xffffffff; for (const x of b) c = crcTable[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

const parts = [], central = [];
let offset = 0;
for (const f of files) {
  const name = Buffer.from(path.relative(SRC, f).split(path.sep).join("/"));
  const data = fs.readFileSync(f), comp = zlib.deflateRawSync(data), crc = crc32(data);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0, 6); local.writeUInt16LE(8, 8);
  local.writeUInt16LE(0, 10); local.writeUInt16LE(0x21, 12); local.writeUInt32LE(crc, 14);
  local.writeUInt32LE(comp.length, 18); local.writeUInt32LE(data.length, 22); local.writeUInt16LE(name.length, 26); local.writeUInt16LE(0, 28);
  const cen = Buffer.alloc(46);
  cen.writeUInt32LE(0x02014b50, 0); cen.writeUInt16LE(20, 4); cen.writeUInt16LE(20, 6); cen.writeUInt16LE(0, 8); cen.writeUInt16LE(8, 10);
  cen.writeUInt16LE(0, 12); cen.writeUInt16LE(0x21, 14); cen.writeUInt32LE(crc, 16); cen.writeUInt32LE(comp.length, 20); cen.writeUInt32LE(data.length, 24);
  cen.writeUInt16LE(name.length, 28); cen.writeUInt32LE(offset, 42);
  parts.push(local, name, comp); central.push(cen, name);
  offset += 30 + name.length + comp.length;
}
const cenBuf = Buffer.concat(central), end = Buffer.alloc(22);
end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
end.writeUInt32LE(cenBuf.length, 12); end.writeUInt32LE(offset, 16);
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, Buffer.concat([...parts, cenBuf, end]));
console.log(`${OUT}: ${files.length} files, version ${version}`);
