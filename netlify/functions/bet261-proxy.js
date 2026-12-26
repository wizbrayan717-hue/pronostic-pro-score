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
const ALLOWED_ENDPOINTS = new Set(['matches', 'ranking', 'results']);

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, Accept, Authorization',
  'Access-Control-Expose-Headers': 'X-Sporty-Time-Ms, Date',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
};

export const handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') {
    return {
      statusCode: 204,
      headers: CORS_HEADERS,
      body: '',
    };
  }

  if (event.httpMethod && event.httpMethod !== 'GET') {
    return {
      statusCode: 405,
      headers: CORS_HEADERS,
      body: JSON.stringify({ error: 'Method not allowed' }),
    };
  }

  const query = event.queryStringParameters || {};
  const leagueId = String(query.leagueId || '').trim();
  const endpoint = String(query.endpoint || '').trim().replace(/^\/+/, '');

  if (!ALLOWED_LEAGUE_IDS.has(leagueId)) {
    return {
      statusCode: 400,
      headers: CORS_HEADERS,
      body: JSON.stringify({
        error: 'Invalid leagueId. Allowed: 8035, 8036, 8037, 8042, 8043, 8044, 8056, 8060.',
      }),
    };
  }

  if (!ALLOWED_ENDPOINTS.has(endpoint)) {
    return {
      statusCode: 400,
      headers: CORS_HEADERS,
      body: JSON.stringify({
        error: 'Invalid endpoint. Allowed: matches, ranking, results.',
      }),
    };
  }

  const extraParams = new URLSearchParams();
  for (const [key, val] of Object.entries(query)) {
    if (key === 'leagueId' || key === 'endpoint' || key === 'fresh' || val === undefined || val === null) {
      continue;
    }
    extraParams.set(key, String(val));
  }

  const qs = extraParams.toString();
  const upstreamUrl = `${UPSTREAM_BASE}/${encodeURIComponent(leagueId)}/${encodeURIComponent(endpoint)}${qs ? `?${qs}` : ''}`;

  try {
    const response = await fetch(upstreamUrl, {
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
      if (endpoint === 'ranking' && (response.status === 400 || response.status === 404)) {
        return {
          statusCode: 200,
          headers: CORS_HEADERS,
          body: JSON.stringify({ teams: [], unavailable: true }),
        };
      }
      return {
        statusCode: 502,
        headers: CORS_HEADERS,
        body: JSON.stringify({
          error: `Upstream error (${response.status})`,
        }),
      };
    }

    const hdrDate = response.headers.get('date');
    const parsedHdr = hdrDate ? Date.parse(hdrDate) : NaN;
    const upstreamTimeMs = Number.isFinite(parsedHdr) ? parsedHdr : Date.now();
    const data = await response.json();
    return {
      statusCode: 200,
      headers: {
        ...CORS_HEADERS,
        'X-Sporty-Time-Ms': String(upstreamTimeMs),
      },
      body: JSON.stringify(data),
    };
  } catch (err) {
    return {
      statusCode: 502,
      headers: CORS_HEADERS,
      body: JSON.stringify({
        error: 'InstantLeagues upstream unavailable',
        detail: err instanceof Error ? err.message : 'Unknown error',
      }),
    };
  }
};
