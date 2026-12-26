import 'dotenv/config';
import { GoogleGenAI } from '@google/genai';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const UPSTREAM_BASE = 'https://hg-event-api-prod.sporty-tech.net/api/instantleagues';
const ALLOWED_LEAGUE_IDS = new Set([
  '8035',
  '8036',
  '8037',
  '8040',
  '8042',
  '8043',
  '8044',
  '8056',
  '8060',
  '8065',
]);

interface CacheEntry {
  expiresAt: number;
  data: unknown;
  upstreamTimeMs: number;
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

async function fetchUpstreamJson(
  cacheKey: string,
  url: string,
  ttlMs: number,
  bypassCache = false
): Promise<{ data: unknown; upstreamTimeMs: number }> {
  const now = Date.now();
  if (!bypassCache) {
    const cached = responseCache.get(cacheKey);
    if (cached && cached.expiresAt > now) {
      return { data: cached.data, upstreamTimeMs: Date.now() };
    }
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

  const hdrDate = response.headers.get('date');
  const parsedHdr = hdrDate ? Date.parse(hdrDate) : NaN;
  const upstreamTimeMs = Number.isFinite(parsedHdr) ? parsedHdr : Date.now();

  const data: unknown = await response.json();
  responseCache.set(cacheKey, {
    expiresAt: now + ttlMs,
    data,
    upstreamTimeMs,
  });

  // Prevent unbounded memory growth
  if (responseCache.size > 120) {
    const oldestKey = responseCache.keys().next().value;
    if (oldestKey) responseCache.delete(oldestKey);
  }

  return { data, upstreamTimeMs };
}

const GEMINI_SYSTEM_INSTRUCTION =
  "Tu es un analyste football concis et rigoureux. Tu reçois les résultats déjà calculés par un modèle statistique de Poisson à partir des cotes 1, N, 2. " +
  "Rédige une explication courte en français (2 à 4 phrases maximum, texte brut sans puces ni markdown). " +
  "RÈGLE ABSOLUE : n'invente, ne recalcule et ne modifie AUCUN chiffre, score ou pourcentage ; cite uniquement ceux fournis dans les données. " +
  "Rappelle brièvement que le football reste aléatoire et qu'aucun résultat n'est garanti.";

interface PredictionExplainPayload {
  equipeDomicile: string;
  equipeExterieur: string;
  classementDomicile?: string;
  classementExterieur?: string;
  forceDomicile?: string;
  forceExterieur?: string;
  outsiderFavori?: boolean;
  cotes?: { c1?: string; cN?: string; c2?: string };
  margeBookmaker?: string;
  lambdaDomicile?: string;
  lambdaExterieur?: string;
  probabilites1N2?: { domicile?: string; nul?: string; exterieur?: string };
  scoreExactProbable?: { score?: string; pourcentage?: string };
  top5Scores?: Array<{ score?: string; pourcentage?: string }>;
  overUnder?: {
    over15?: string;
    under15?: string;
    over25?: string;
    under25?: string;
    over35?: string;
    under35?: string;
  };
  btts?: { oui?: string; non?: string };
  doubleChance?: { d1N?: string; d12?: string; dN2?: string };
}

function buildGeminiExplainPrompt(p: PredictionExplainPayload): string {
  const top5 = Array.isArray(p.top5Scores)
    ? p.top5Scores.slice(0, 5).map((s) => `${s.score} (${s.pourcentage} %)`).join(', ')
    : '';
  return [
    `Explique de façon claire et brève cette prédiction Virtuel Football pour ${p.equipeDomicile} vs ${p.equipeExterieur} :`,
    `- Domicile (${p.equipeDomicile}) : ${p.classementDomicile ?? 'n/d'} | force combinée : ${p.forceDomicile ?? 'n/d'} %`,
    `- Extérieur (${p.equipeExterieur}) : ${p.classementExterieur ?? 'n/d'} | force combinée : ${p.forceExterieur ?? 'n/d'} %`,
    `- Pondération utilisée : 40 % cotes, 30 % classement, 30 % forme (5 derniers matchs : V=3, N=1, D=0)`,
    `- Cotes saisies : 1 = ${p.cotes?.c1}, N = ${p.cotes?.cN}, 2 = ${p.cotes?.c2} (marge bookmaker : ${p.margeBookmaker} %)`,
    `- Buts attendus (Poisson base 4.0) : lambda domicile = ${p.lambdaDomicile}, lambda extérieur = ${p.lambdaExterieur}`,
    p.outsiderFavori
      ? `- Remarque : l'équipe à plus grosse cote ressort devant grâce à son classement et/ou sa forme.`
      : '',
    `- Probabilités 1 / N / 2 (scores 0-0 à 6-6) : 1 = ${p.probabilites1N2?.domicile} %, N = ${p.probabilites1N2?.nul} %, 2 = ${p.probabilites1N2?.exterieur} %`,
    `- Score exact le plus probable : ${p.scoreExactProbable?.score} (${p.scoreExactProbable?.pourcentage} %)`,
    `- Top 5 scores : ${top5}`,
    `- Over/Under : Over 1.5 = ${p.overUnder?.over15} % / Under 1.5 = ${p.overUnder?.under15} %, Over 2.5 = ${p.overUnder?.over25} % / Under 2.5 = ${p.overUnder?.under25} %, Over 3.5 = ${p.overUnder?.over35} % / Under 3.5 = ${p.overUnder?.under35} %`,
    `- BTTS (les deux équipes marquent) : Oui = ${p.btts?.oui} %, Non = ${p.btts?.non} %`,
    `- Double chance : 1N = ${p.doubleChance?.d1N} %, 12 = ${p.doubleChance?.d12} %, N2 = ${p.doubleChance?.dN2} %`,
  ]
    .filter(Boolean)
    .join('\n');
}

let cachedGeminiClient: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  if (!cachedGeminiClient) {
    cachedGeminiClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedGeminiClient;
}

async function handleGeminiExplain(req: Request, res: Response): Promise<void> {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'no-store');

  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({ error: 'Gemini proxy not configured' });
    return;
  }

  const prediction = (req.body as { prediction?: PredictionExplainPayload } | undefined)?.prediction;
  if (
    !prediction ||
    typeof prediction !== 'object' ||
    typeof prediction.equipeDomicile !== 'string' ||
    typeof prediction.equipeExterieur !== 'string' ||
    !prediction.scoreExactProbable
  ) {
    res.status(400).json({ error: 'Missing prediction data' });
    return;
  }

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: buildGeminiExplainPrompt(prediction),
      system_instruction: GEMINI_SYSTEM_INSTRUCTION,
      generation_config: { thinking_level: 'low' },
      store: false,
    });

    const explanation = (interaction.output_text ?? '').trim();
    if (!explanation) {
      res.status(502).json({ error: 'Empty explanation returned' });
      return;
    }

    res.json({ explanation });
  } catch (err) {
    const status = (err as { status?: number })?.status;
    res.status(status === 429 ? 429 : 502).json({
      error: 'Gemini explanation unavailable',
    });
  }
}

async function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '64kb' }));

  // InstantLeagues Proxy Routes (8035, 8040, 8056, 8060, 8065)
  app.get('/api/instantleagues/:leagueId/matches', async (req: Request, res: Response) => {
    const leagueId = String(req.params.leagueId || '').trim();
    if (!ALLOWED_LEAGUE_IDS.has(leagueId)) {
      res.status(400).json({ error: 'Invalid leagueId. Allowed: 8035, 8036, 8037, 8042, 8043, 8044, 8056, 8060.' });
      return;
    }

    try {
      const { data } = await fetchUpstreamJson(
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
      res.status(400).json({ error: 'Invalid leagueId. Allowed: 8035, 8036, 8037, 8042, 8043, 8044, 8056, 8060.' });
      return;
    }

    try {
      const { data } = await fetchUpstreamJson(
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
      res.status(400).json({ error: 'Invalid leagueId. Allowed: 8035, 8036, 8037, 8042, 8043, 8044, 8056, 8060.' });
      return;
    }

    const skip = parseBoundedInt(req.query.skip, 0, 0, 500);
    const take = parseBoundedInt(req.query.take, 50, 1, 100);

    try {
      const { data } = await fetchUpstreamJson(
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

  // Unified Bet261 Netlify-compatible proxy route (works identically in AI Studio dev & Netlify production)
  app.options('/.netlify/functions/bet261-proxy', (_req: Request, res: Response) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept, Authorization');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.status(204).end();
  });

  app.get('/.netlify/functions/bet261-proxy', async (req: Request, res: Response) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Expose-Headers', 'X-Sporty-Time-Ms, Date');
    res.setHeader('Cache-Control', 'no-store');

    const leagueId = String(req.query.leagueId || '').trim();
    const endpoint = String(req.query.endpoint || '').trim().replace(/^\/+/, '');

    if (!ALLOWED_LEAGUE_IDS.has(leagueId)) {
      res.status(400).json({ error: 'Invalid leagueId. Allowed: 8035, 8036, 8037, 8042, 8043, 8044, 8056, 8060.' });
      return;
    }

    if (endpoint !== 'matches' && endpoint !== 'ranking' && endpoint !== 'results') {
      res.status(400).json({ error: 'Invalid endpoint. Allowed: matches, ranking, results.' });
      return;
    }

    const bypassCache = String(req.query.fresh || '') === '1';

    if (endpoint === 'matches') {
      try {
        const { data, upstreamTimeMs } = await fetchUpstreamJson(
          `matches:${leagueId}`,
          `${UPSTREAM_BASE}/${leagueId}/matches`,
          2000,
          bypassCache
        );
        res.setHeader('X-Sporty-Time-Ms', String(upstreamTimeMs));
        res.json(data);
      } catch {
        res.status(502).json({ error: 'InstantLeagues matches upstream unavailable' });
      }
      return;
    }

    if (endpoint === 'ranking') {
      try {
        const { data, upstreamTimeMs } = await fetchUpstreamJson(
          `ranking:${leagueId}`,
          `${UPSTREAM_BASE}/${leagueId}/ranking`,
          12000,
          bypassCache
        );
        res.setHeader('X-Sporty-Time-Ms', String(upstreamTimeMs));
        res.json(data);
      } catch (err) {
        const status = (err as { status?: number })?.status;
        if (status === 400 || status === 404) {
          res.setHeader('X-Sporty-Time-Ms', String(Date.now()));
          res.json({ teams: [], unavailable: true });
          return;
        }
        res.status(502).json({ error: 'InstantLeagues ranking upstream unavailable' });
      }
      return;
    }

    const skip = parseBoundedInt(req.query.skip, 0, 0, 500);
    const take = parseBoundedInt(req.query.take, 50, 1, 100);
    try {
      const { data, upstreamTimeMs } = await fetchUpstreamJson(
        `results:${leagueId}:${skip}:${take}`,
        `${UPSTREAM_BASE}/${leagueId}/results?skip=${skip}&take=${take}`,
        2000,
        bypassCache
      );
      res.setHeader('X-Sporty-Time-Ms', String(upstreamTimeMs));
      res.json(data);
    } catch {
      res.status(502).json({ error: 'InstantLeagues results upstream unavailable' });
    }
  });

  // Unified Gemini Explanation proxy route (works identically in AI Studio dev & Netlify production)
  app.options('/.netlify/functions/gemini-proxy', (_req: Request, res: Response) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.status(204).end();
  });
  app.post('/.netlify/functions/gemini-proxy', handleGeminiExplain);
  app.post('/api/gemini/explain', handleGeminiExplain);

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
