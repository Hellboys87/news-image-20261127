// main.ts — entrypoint for the news-image-20261127 entry.
//
// What it does, in three short moves:
//   1. Read entry.png from this repository and check it is a real PNG
//      inside the competition limits (at most 1024x1024, at most 1 MiB).
//   2. Copy it to $MAKEFUN_OUTPUT_DIR/entry.png (or /output/entry.png),
//      writing to a temporary name in the same folder first and then
//      renaming, so a reader never sees a half-written file.
//   3. Read the copy back and confirm its bytes match the source exactly.
//
// Standard library only; no network, no arguments, no side effects
// besides the one output file.

import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const MAX_BYTES = 1024 * 1024; // 1 MiB
const MAX_SIDE = 1024; // pixels
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function fail(message: string): never {
  console.error(`error: ${message}`);
  process.exit(1);
}

// The image lives next to this file, wherever the repository was checked out.
const here = dirname(fileURLToPath(import.meta.url));
const sourcePath = join(here, "entry.png");

if (!existsSync(sourcePath)) fail(`entry.png not found next to main.ts (${sourcePath})`);
const bytes = readFileSync(sourcePath);
if (bytes.length > MAX_BYTES) fail(`entry.png is ${bytes.length} bytes, over the 1 MiB limit`);
if (bytes.length < 33 || !bytes.subarray(0, 8).equals(PNG_MAGIC)) {
  fail("entry.png does not start with a PNG signature");
}
// PNG layout: 8-byte signature, 4-byte chunk length, 4-byte "IHDR",
// then width and height as 4-byte big-endian integers.
if (bytes.toString("ascii", 12, 16) !== "IHDR") fail("entry.png has no IHDR chunk where one belongs");
const width = bytes.readUInt32BE(16);
const height = bytes.readUInt32BE(20);
if (width === 0 || height === 0 || width > MAX_SIDE || height > MAX_SIDE) {
  fail(`entry.png is ${width}x${height}, over the 1024x1024 limit`);
}

const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
mkdirSync(outDir, { recursive: true });
const destPath = join(outDir, "entry.png");
const tmpPath = join(outDir, `.entry.png.tmp-${process.pid}`);
try {
  writeFileSync(tmpPath, bytes);
  renameSync(tmpPath, destPath);
} catch (err) {
  try { rmSync(tmpPath, { force: true }); } catch { /* nothing left to clean */ }
  fail(`could not write ${destPath}: ${(err as Error).message}`);
}

// Prove the copy is whole: same length and same sha256 as the source.
const written = readFileSync(destPath);
const digest = (b: Buffer) => createHash("sha256").update(b).digest("hex");
if (written.length !== bytes.length || digest(written) !== digest(bytes)) {
  fail("written entry.png does not match the source byte for byte");
}

console.log(`wrote ${destPath} (${width}x${height}, ${bytes.length} bytes, sha256 ${digest(bytes)})`);
