/**
 * 像素图搜索核心：复用 pixel-search-zh 的索引引擎与数据，提供搜索和 PNG 导出。
 * 仅使用 Node 内置模块；上游仓库保持原样，不修改。
 */
import { deflateSync, gunzipSync } from 'node:zlib';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SearchEngine } from '../pixel-search-zh/scripts/engine.ts';

const SPRITE = 16;
const here = dirname(fileURLToPath(import.meta.url));
export const DATA_DIR = join(here, '..', 'pixel-search-zh', 'data');
const ZH_PATH = join(here, '..', 'pixel-search-zh', 'assets', 'zh.json');

const gz = (name) => gunzipSync(readFileSync(join(DATA_DIR, name)));
const lines = (bytes) => new TextDecoder().decode(bytes).split('\n');
const int8 = (name) => {
  const b = readFileSync(join(DATA_DIR, name));
  return new Int8Array(b.buffer, b.byteOffset, b.length);
};

if (!existsSync(join(DATA_DIR, 'manifest.json'))) {
  throw new Error(`找不到图库数据：${DATA_DIR}`);
}

const manifest = JSON.parse(readFileSync(join(DATA_DIR, 'manifest.json'), 'utf8'));
const engine = new SearchEngine({
  dims: manifest.dims,
  subjects: lines(gz('subjects.txt.z')),
  termsA: lines(gz('terms-a.txt.z')),
  vecA: int8('vec-a.bin'),
  freqA: gz('freq-a.bin.z'),
  vecS: int8('vec-s.bin'),
});
engine.setGeneralVocabulary(lines(gz('terms-b.txt.z')), int8('vec-b.bin'));
engine.setCatalog(new Uint32Array(gz('catalog-subjects.bin.z').slice().buffer));
engine.setCaptions(gz('catalog-captions.bin.z'));

const palette = gz('palette.bin.z');
const zh = JSON.parse(readFileSync(ZH_PATH, 'utf8'));
const zhMax = Math.max(1, ...Object.keys(zh).map((k) => k.length));

export const CATALOG_SPRITES = manifest.catalog_sprites;
export const DATASET_SPRITES = manifest.dataset_sprites;
export const SUBJECTS = manifest.subjects;

const CJK = /[㐀-鿿]/;
function toEnglish(query) {
  const out = [];
  const unknown = [];
  let i = 0;
  while (i < query.length) {
    if (!CJK.test(query[i])) {
      out.push(query[i++]);
      continue;
    }
    let n = Math.min(zhMax, query.length - i);
    for (; n >= 1; n--) if (zh[query.slice(i, i + n)]) break;
    if (n >= 1) {
      out.push(` ${zh[query.slice(i, i + n)]} `);
      i += n;
    } else {
      if (!'的了和与跟个只一些'.includes(query[i])) unknown.push(query[i]);
      i++;
    }
  }
  return { english: out.join('').replace(/\s+/g, ' ').trim(), unknown };
}

const pageCache = new Map();
function readSprite(sprite) {
  const per = manifest.page_sprites;
  const page = Math.floor(sprite / per);
  let bytes = pageCache.get(page);
  if (!bytes) {
    bytes = gz(join('pages', `${page}.bin.z`));
    pageCache.set(page, bytes);
  }
  const count = Math.min(per, manifest.catalog_sprites - page * per);
  let colors = count;
  const offset = sprite - page * per;
  for (let s = 0; s < offset; s++) colors += bytes[s] * 2;
  let indices = count;
  for (let s = 0; s < count; s++) indices += bytes[s] * 2;
  indices += offset * SPRITE * SPRITE;
  const rgba = new Uint8Array(SPRITE * SPRITE * 4);
  for (let p = 0; p < SPRITE * SPRITE; p++) {
    const local = bytes[indices + p];
    const token = bytes[colors + local * 2] | (bytes[colors + local * 2 + 1] << 8);
    if (token === 0) continue;
    rgba.set([palette[token * 3], palette[token * 3 + 1], palette[token * 3 + 2], 255], p * 4);
  }
  return rgba;
}

const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
  return Buffer.concat([head, data, crc]);
}
function png(rgba, w, h) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    Buffer.from(rgba.buffer, rgba.byteOffset + y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', new Uint8Array(0)),
  ]);
}
function upscale(rgba, k) {
  const out = new Uint8Array(SPRITE * k * SPRITE * k * 4);
  for (let y = 0; y < SPRITE * k; y++)
    for (let x = 0; x < SPRITE * k; x++) {
      const s = Math.floor(y / k) * SPRITE * 4 + Math.floor(x / k) * 4;
      out.set(rgba.subarray(s, s + 4), (y * SPRITE * k + x) * 4);
    }
  return out;
}

export function search(query, n = 24) {
  const { english, unknown } = toEnglish(String(query || '').trim());
  if (!english) return { query: String(query || ''), english, unknown, matched: 0, mode: 'empty', results: [] };
  const hit = engine.search(english, Math.max(n, 50), false);
  const results = Array.from(hit.sprites.slice(0, n)).map((id) => ({
    id,
    subject: engine.subjectOf(id),
    caption: engine.caption(id),
  }));
  return { query, english, unknown, matched: hit.matched, mode: hit.mode, results };
}

export function spritePng(id, scale = 8, bgHex = null) {
  if (!Number.isInteger(id) || id < 0 || id >= CATALOG_SPRITES) throw new RangeError('图片编号超出范围');
  const k = Math.min(16, Math.max(1, Number(scale) || 8));
  let rgba = upscale(readSprite(id), k);
  const bg = /^([0-9a-f]{6})$/i.exec(bgHex || '')?.[1];
  if (bg) {
    const fill = [0, 2, 4].map((i) => parseInt(bg.slice(i, i + 2), 16)).concat(255);
    for (let p = 0; p < rgba.length; p += 4) if (rgba[p + 3] === 0) rgba.set(fill, p);
  }
  return png(rgba, SPRITE * k, SPRITE * k);
}
