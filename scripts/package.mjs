import {readFile, mkdir, writeFile, copyFile} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import {deflateRawSync} from "node:zlib";
import {createHash} from "node:crypto";

const root = new URL("../", import.meta.url);
const manifest = JSON.parse(await readFile(new URL("module.json", root), "utf8"));
const pkg = JSON.parse(await readFile(new URL("package.json", root), "utf8"));
if (manifest.version !== pkg.version || manifest.id !== "multi-point-token-vision") throw Error("Invalid package metadata");
const zipName = `${manifest.id}-${manifest.version}.zip`;
if (!manifest.download.endsWith(`/${zipName}`)) throw Error("Download URL does not match ZIP name");

// Small, dependency-free ZIP writer: UTF-8 names, raw DEFLATE, CRC32, fixed DOS date.
function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}
const local = [], central = [];
let offset = 0;
const files = ["module.json", "README.md", "CHANGELOG.md", "FLAT-CHECK-AUDIT.md", ...manifest.esmodules, ...(manifest.styles ?? []), "scripts/cover.mjs", "scripts/settings.mjs", "scripts/stealth.mjs", "scripts/stealth-rules.mjs", "scripts/stealth-ui.mjs", "scripts/stealth-conditions.mjs", "scripts/invisibility.mjs", "scripts/stealth-senses.mjs", "scripts/seek.mjs", "scripts/detection-tools.mjs", "scripts/take-cover.mjs", "scripts/mirror-image.mjs", "scripts/flat-checks.mjs"];
for (const path of files) {
  if (path.includes("..") || path.startsWith("/")) throw Error("Invalid package path");
  const bytes = await readFile(new URL(path, root));
  const compressed = deflateRawSync(bytes);
  const name = Buffer.from(`${manifest.id}/${path}`);
  const crc = crc32(bytes);
  const header = Buffer.alloc(30);
  header.writeUInt32LE(0x04034b50, 0);
  header.writeUInt16LE(20, 4);
  header.writeUInt16LE(0x800, 6);
  header.writeUInt16LE(8, 8);
  header.writeUInt16LE(33, 12);
  header.writeUInt32LE(crc, 14);
  header.writeUInt32LE(compressed.length, 18);
  header.writeUInt32LE(bytes.length, 22);
  header.writeUInt16LE(name.length, 26);
  local.push(header, name, compressed);
  const directory = Buffer.alloc(46);
  directory.writeUInt32LE(0x02014b50, 0);
  directory.writeUInt16LE(20, 4);
  header.copy(directory, 6, 4, 30);
  directory.writeUInt32LE(offset, 42);
  central.push(directory, name);
  offset += header.length + name.length + compressed.length;
}
const directoryBytes = Buffer.concat(central);
const end = Buffer.alloc(22);
end.writeUInt32LE(0x06054b50, 0);
end.writeUInt16LE(files.length, 8);
end.writeUInt16LE(files.length, 10);
end.writeUInt32LE(directoryBytes.length, 12);
end.writeUInt32LE(offset, 16);
const archive = Buffer.concat([...local, directoryBytes, end]);
const dist = new URL("dist/", root);
await mkdir(dist, {recursive: true});
await writeFile(new URL(zipName, dist), archive);
await copyFile(new URL("module.json", root), new URL("module.json", dist));
console.log(fileURLToPath(new URL(zipName, dist)));
console.log(`SHA256 ${createHash("sha256").update(archive).digest("hex")}`);
