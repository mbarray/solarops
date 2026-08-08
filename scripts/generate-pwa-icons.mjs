#!/usr/bin/env node
/**
 * Regenerates PWA icons from public/brand/albarray-mark.svg
 * Usage: node scripts/generate-pwa-icons.mjs
 */
import sharp from "sharp";
import { readFileSync, mkdirSync } from "fs";

mkdirSync("public/icons", { recursive: true });
const svg = readFileSync("public/brand/albarray-mark.svg");

async function make(size, name, { maskable = false } = {}) {
  const pad = maskable ? Math.round(size * 0.12) : Math.round(size * 0.08);
  const inner = size - pad * 2;
  const mark = await sharp(svg)
    .resize(inner, inner, {
      fit: "contain",
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .png()
    .toBuffer();
  await sharp({
    create: {
      width: size,
      height: size,
      channels: 4,
      background: { r: 15, g: 23, b: 42, alpha: 1 },
    },
  })
    .composite([{ input: mark, left: pad, top: pad }])
    .png()
    .toFile(`public/icons/${name}`);
  console.log("wrote", name);
}

await make(192, "icon-192.png");
await make(512, "icon-512.png");
await make(512, "icon-512-maskable.png", { maskable: true });
await make(180, "apple-touch-icon.png");
console.log("PWA icons ready");
