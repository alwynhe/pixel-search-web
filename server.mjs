/**
 * 本地像素图搜索网站：中文输入 → 关联图片。
 * 启动：node E:\apps\pixel-search-web\server.mjs
 * 默认监听 127.0.0.1:8765，仅本机访问。
 */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CATALOG_SPRITES, DATASET_SPRITES, SUBJECTS, search, spritePng } from './core.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PIXEL_WEB_PORT || 8765);
const HOST = process.env.PIXEL_WEB_HOST || '127.0.0.1';

const json = (res, status, body) => {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
};

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const path = decodeURIComponent(url.pathname);

    if (path === '/' || path === '/index.html') {
      const html = await readFile(join(here, 'public', 'index.html'));
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(html);
    }

    if (path === '/api/health') {
      return json(res, 200, { ok: true, catalogSprites: CATALOG_SPRITES, datasetSprites: DATASET_SPRITES, subjects: SUBJECTS });
    }

    if (path === '/api/search') {
      const q = url.searchParams.get('q') ?? '';
      const n = Math.min(60, Math.max(1, Number(url.searchParams.get('n')) || 24));
      const started = Date.now();
      const result = search(q, n);
      return json(res, 200, { ...result, elapsedMs: Date.now() - started });
    }

    if (path === '/sprite.png') {
      const id = Number(url.searchParams.get('id'));
      const scale = url.searchParams.get('scale') ?? 10;
      const bg = url.searchParams.get('bg');
      const png = spritePng(id, scale, bg);
      res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=86400' });
      return res.end(png);
    }

    return json(res, 404, { error: '未找到该路径' });
  } catch (err) {
    return json(res, 400, { error: err instanceof Error ? err.message : String(err) });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`像素图搜索网站已启动：http://${HOST}:${PORT}/`);
  console.log(`图库：${DATASET_SPRITES.toLocaleString()} 张（CC0 1.0），引擎已就绪。`);
});
