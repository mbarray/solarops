#!/usr/bin/env node
/**
 * Regenerates favicon + Open Graph share images from Albarray brand assets.
 * Usage: node scripts/generate-share-assets.mjs
 */
import sharp from "sharp";
import { readFileSync, mkdirSync, writeFileSync, unlinkSync, existsSync } from "fs";

mkdirSync("public/icons", { recursive: true });
mkdirSync("public/og", { recursive: true });

const svg = readFileSync("public/brand/albarray-mark.svg");
const logo = readFileSync("public/brand/albarray-consulting.png");

async function markOnSlate(size, padRatio = 0.08) {
  const pad = Math.round(size * padRatio);
  const inner = size - pad * 2;
  const mark = await sharp(svg)
    .resize(inner, inner, {
      fit: "contain",
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .png()
    .toBuffer();

  return sharp({
    create: {
      width: size,
      height: size,
      channels: 4,
      background: { r: 15, g: 23, b: 42, alpha: 1 },
    },
  })
    .composite([{ input: mark, left: pad, top: pad }])
    .png()
    .toBuffer();
}

const fav32 = await markOnSlate(32, 0.06);
const fav48 = await markOnSlate(48, 0.06);
const fav180 = await markOnSlate(180, 0.08);
const fav192 = await markOnSlate(192, 0.08);
const fav512 = await markOnSlate(512, 0.08);
const fav512m = await markOnSlate(512, 0.12);

writeFileSync("public/icons/icon-32.png", fav32);
writeFileSync("public/icons/icon-48.png", fav48);
writeFileSync("public/icons/apple-touch-icon.png", fav180);
writeFileSync("public/icons/icon-192.png", fav192);
writeFileSync("public/icons/icon-512.png", fav512);
writeFileSync("public/icons/icon-512-maskable.png", fav512m);
writeFileSync("public/favicon.png", fav32);

// Replace Next.js default triangle favicon
await sharp(fav48).resize(32, 32).png().toFile("src/app/favicon.ico");
await sharp(fav48).resize(48, 48).png().toFile("public/favicon.ico");

// Next.js app icon (served as /icon)
await sharp(fav192).png().toFile("src/app/icon.png");
await sharp(fav180).png().toFile("src/app/apple-icon.png");

// Remove stale default if present as separate file name confusion
if (existsSync("src/app/icon.svg")) unlinkSync("src/app/icon.svg");

// OG banner 1200×630 — Albarray Consulting on dark slate
const ogW = 1200;
const ogH = 630;
const logoResized = await sharp(logo)
  .resize(Math.round(ogW * 0.7), Math.round(ogH * 0.38), {
    fit: "contain",
    background: { r: 255, g: 255, b: 255, alpha: 0 },
  })
  .png()
  .toBuffer();
const logoMeta = await sharp(logoResized).metadata();
const lx = Math.round((ogW - (logoMeta.width || 0)) / 2);
const ly = Math.round((ogH - (logoMeta.height || 0)) / 2) - 28;

const cardW = Math.min(ogW - 120, (logoMeta.width || 800) + 96);
const cardH = Math.min(ogH - 140, (logoMeta.height || 280) + 96);
const cardX = Math.round((ogW - cardW) / 2);
const cardY = Math.round((ogH - cardH) / 2) - 28;
const cardSvg = Buffer.from(
  `<svg width="${cardW}" height="${cardH}" xmlns="http://www.w3.org/2000/svg">
    <rect width="100%" height="100%" rx="28" fill="#ffffff"/>
  </svg>`,
);
const subtitle = Buffer.from(
  `<svg width="${ogW}" height="56" xmlns="http://www.w3.org/2000/svg">
    <text x="50%" y="34" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="26" fill="#94a3b8">SolarOps · Solar Station Supervision</text>
  </svg>`,
);

await sharp({
  create: {
    width: ogW,
    height: ogH,
    channels: 4,
    background: { r: 2, g: 6, b: 23, alpha: 1 },
  },
})
  .composite([
    { input: cardSvg, left: cardX, top: cardY },
    { input: logoResized, left: lx, top: ly },
    { input: subtitle, left: 0, top: cardY + cardH + 12 },
  ])
  .png()
  .toFile("public/og/solarops-og.png");

// Square share image (messaging apps)
await sharp({
  create: {
    width: 512,
    height: 512,
    channels: 4,
    background: { r: 255, g: 255, b: 255, alpha: 1 },
  },
})
  .composite([
    {
      input: await sharp(logo)
        .resize(440, 154, {
          fit: "contain",
          background: { r: 255, g: 255, b: 255, alpha: 0 },
        })
        .png()
        .toBuffer(),
      left: 36,
      top: 179,
    },
  ])
  .png()
  .toFile("public/og/albarray-share.png");

console.log("Albarray favicon + OG assets ready");
