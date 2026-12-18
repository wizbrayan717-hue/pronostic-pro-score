import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const UPSTREAM_BASE = 'https://hg-event-api-prod.sporty-tech.net/api/instantleagues';
const ALLOWED_LEAGUE_IDS = new Set(['8035', '8040', '8056', '8060', '8065']);

interface CacheEntry {
  expiresAt: number;
  data: unknown;
}

const responseCache = new Map<string, CacheEntry>();

function parseBoundedInt(
  raw: unknown,
  defaultVal: number,
  min: number,
  max: number
): number {
  if (typeof raw !== 'string') return defaultVal;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || Number.isNaN(parsed)) return defaultVal;
  return Math.min(max, Math.max(min, parsed));
}

async function fetchUpstreamJson(cacheKey: string, url: string, ttlMs: number): Promise<unknown> {
  const now = Date.now();
  const cached = responseCache.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    return cached.data;
  }

  const response = await fetch(url, {
    method: 'GET',
    headers: {
      Origin: 'https://www.bet261.mg',
      Referer: 'https://www.bet261.mg/',
      Accept: 'application/json',
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
    },
    signal: AbortSignal.timeout(12000),
  });

  if (!response.ok) {
    const err = new Error(`Upstream status ${response.status}`) as Error & { status?: number };
    err.status = response.status;
    throw err;
  }

  const data: unknown = await response.json();
  responseCache.set(cacheKey, {
    expiresAt: now + ttlMs,
    data,
  });

  // Prevent unbounded memory growth
  if (responseCache.size > 120) {
    const oldestKey = responseCache.keys().next().value;
    if (oldestKey) responseCache.delete(oldestKey);
  }

  return data;
}

async function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // InstantLeagues Proxy Routes (8035, 8040, 8056, 8060, 8065)
  app.get('/api/instantleagues/:leagueId/matches', async (req: Request, res: Response) => {
    const leagueId = String(req.params.leagueId || '').trim();
    if (!ALLOWED_LEAGUE_IDS.has(leagueId)) {
      res.status(400).json({ error: 'Invalid leagueId. Allowed: 8035, 8040, 8056, 8060, 8065.' });
      return;
    }

    try {
      const data = await fetchUpstreamJson(
        `matches:${leagueId}`,
        `${UPSTREAM_BASE}/${leagueId}/matches`,
        5000
      );
      res.setHeader('Cache-Control', 'no-store');
      res.json(data);
    } catch {
      res.status(502).json({ error: 'InstantLeagues matches upstream unavailable' });
    }
  });

  app.get('/api/instantleagues/:leagueId/ranking', async (req: Request, res: Response) => {
    const leagueId = String(req.params.leagueId || '').trim();
    if (!ALLOWED_LEAGUE_IDS.has(leagueId)) {
      res.status(400).json({ error: 'Invalid leagueId. Allowed: 8035, 8040, 8056, 8060, 8065.' });
      return;
    }

    try {
      const data = await fetchUpstreamJson(
        `ranking:${leagueId}`,
        `${UPSTREAM_BASE}/${leagueId}/ranking`,
        12000
      );
      res.setHeader('Cache-Control', 'no-store');
      res.json(data);
    } catch (err) {
      const status = (err as { status?: number })?.status;
      if (status === 400 || status === 404) {
        res.setHeader('Cache-Control', 'no-store');
        res.json({ teams: [], unavailable: true });
        return;
      }
      res.status(502).json({ error: 'InstantLeagues ranking upstream unavailable' });
    }
  });

  app.get('/api/instantleagues/:leagueId/results', async (req: Request, res: Response) => {
    const leagueId = String(req.params.leagueId || '').trim();
    if (!ALLOWED_LEAGUE_IDS.has(leagueId)) {
      res.status(400).json({ error: 'Invalid leagueId. Allowed: 8035, 8040, 8056, 8060, 8065.' });
      return;
    }

    const skip = parseBoundedInt(req.query.skip, 0, 0, 500);
    const take = parseBoundedInt(req.query.take, 50, 1, 100);

    try {
      const data = await fetchUpstreamJson(
        `results:${leagueId}:${skip}:${take}`,
        `${UPSTREAM_BASE}/${leagueId}/results?skip=${skip}&take=${take}`,
        12000
      );
      res.setHeader('Cache-Control', 'no-store');
      res.json(data);
    } catch {
      res.status(502).json({ error: 'InstantLeagues results upstream unavailable' });
    }
  });

  // Return JSON 404 for unknown /api routes
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API route not found' });
  });

  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    const indexHtml = path.resolve(distDir, 'index.html');
    app.use(express.static(distDir, { index: false }));
    app.get('*', (_req: Request, res: Response) => {
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found');
      }
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`Server listening on http://${HOST}:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
