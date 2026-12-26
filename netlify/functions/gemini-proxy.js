import { GoogleGenAI } from '@google/genai';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, Accept',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
};

const SYSTEM_INSTRUCTION =
  "Tu es un analyste football concis et rigoureux. Tu reçois les résultats déjà calculés par un modèle statistique de Poisson à partir des cotes 1, N, 2. " +
  "Rédige une explication courte en français (2 à 4 phrases maximum, texte brut sans puces ni markdown). " +
  "RÈGLE ABSOLUE : n'invente, ne recalcule et ne modifie AUCUN chiffre, score ou pourcentage ; cite uniquement ceux fournis dans les données. " +
  "Rappelle brièvement que le football reste aléatoire et qu'aucun résultat n'est garanti.";

function buildPromptFromPrediction(prediction) {
  return [
    `Explique de façon claire et brève cette prédiction Virtuel Football pour ${prediction.equipeDomicile} vs ${prediction.equipeExterieur} :`,
    `- Domicile (${prediction.equipeDomicile}) : ${prediction.classementDomicile ?? 'n/d'} | force combinée : ${prediction.forceDomicile ?? 'n/d'} %`,
    `- Extérieur (${prediction.equipeExterieur}) : ${prediction.classementExterieur ?? 'n/d'} | force combinée : ${prediction.forceExterieur ?? 'n/d'} %`,
    `- Pondération utilisée : 40 % cotes, 30 % classement, 30 % forme (5 derniers matchs : V=3, N=1, D=0)`,
    `- Cotes saisies : 1 = ${prediction.cotes?.c1}, N = ${prediction.cotes?.cN}, 2 = ${prediction.cotes?.c2} (marge bookmaker : ${prediction.margeBookmaker} %)`,
    `- Buts attendus (Poisson base 4.0) : lambda domicile = ${prediction.lambdaDomicile}, lambda extérieur = ${prediction.lambdaExterieur}`,
    prediction.outsiderFavori
      ? `- Remarque : l'équipe à plus grosse cote ressort devant grâce à son classement et/ou sa forme.`
      : '',
    `- Probabilités 1 / N / 2 (scores 0-0 à 6-6) : 1 = ${prediction.probabilites1N2?.domicile} %, N = ${prediction.probabilites1N2?.nul} %, 2 = ${prediction.probabilites1N2?.exterieur} %`,
    `- Score exact le plus probable : ${prediction.scoreExactProbable?.score} (${prediction.scoreExactProbable?.pourcentage} %)`,
    `- Top 5 scores : ${(prediction.top5Scores || []).map((s) => `${s.score} (${s.pourcentage} %)`).join(', ')}`,
    `- Over/Under : Over 1.5 = ${prediction.overUnder?.over15} % / Under 1.5 = ${prediction.overUnder?.under15} %, Over 2.5 = ${prediction.overUnder?.over25} % / Under 2.5 = ${prediction.overUnder?.under25} %, Over 3.5 = ${prediction.overUnder?.over35} % / Under 3.5 = ${prediction.overUnder?.under35} %`,
    `- BTTS (les deux équipes marquent) : Oui = ${prediction.btts?.oui} %, Non = ${prediction.btts?.non} %`,
    `- Double chance : 1N = ${prediction.doubleChance?.d1N} %, 12 = ${prediction.doubleChance?.d12} %, N2 = ${prediction.doubleChance?.dN2} %`,
  ]
    .filter(Boolean)
    .join('\n');
}

export const handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') {
    return {
      statusCode: 204,
      headers: CORS_HEADERS,
      body: '',
    };
  }

  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      headers: CORS_HEADERS,
      body: JSON.stringify({ error: 'Method not allowed' }),
    };
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return {
      statusCode: 503,
      headers: CORS_HEADERS,
      body: JSON.stringify({ error: 'Gemini proxy not configured' }),
    };
  }

  let body;
  try {
    body = JSON.parse(event.body || '{}');
  } catch {
    return {
      statusCode: 400,
      headers: CORS_HEADERS,
      body: JSON.stringify({ error: 'Invalid JSON body' }),
    };
  }

  const prediction = body?.prediction;
  if (
    !prediction ||
    typeof prediction !== 'object' ||
    typeof prediction.equipeDomicile !== 'string' ||
    typeof prediction.equipeExterieur !== 'string' ||
    !prediction.scoreExactProbable
  ) {
    return {
      statusCode: 400,
      headers: CORS_HEADERS,
      body: JSON.stringify({ error: 'Missing prediction data' }),
    };
  }

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: buildPromptFromPrediction(prediction),
      system_instruction: SYSTEM_INSTRUCTION,
      generation_config: { thinking_level: 'low' },
      store: false,
    });

    const explanation = (interaction.output_text || '').trim();
    if (!explanation) {
      return {
        statusCode: 502,
        headers: CORS_HEADERS,
        body: JSON.stringify({ error: 'Empty explanation returned' }),
      };
    }

    return {
      statusCode: 200,
      headers: CORS_HEADERS,
      body: JSON.stringify({ explanation }),
    };
  } catch (err) {
    return {
      statusCode: 502,
      headers: CORS_HEADERS,
      body: JSON.stringify({
        error: 'Gemini explanation unavailable',
        detail: err instanceof Error ? err.message : 'Unknown error',
      }),
    };
  }
};
