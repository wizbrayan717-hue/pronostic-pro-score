import {
  AlertTriangle,
  BarChart3,
  Check,
  CheckCircle2,
  ChevronDown,
  Flame,
  Globe,
  Minus,
  RefreshCw,
  Star,
  Target,
  Trophy,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CompetitionId,
  FormResult,
  LiveMatchFixture,
  MatchPredictionResult,
  TeamHistoricalStats,
} from '../types/sports';
import {
  fetchInstantLeagueBundle,
  getLeagueLabel,
  InstantLeagueBundle,
  LEAGUES_CONFIG,
  teamsMatch,
} from '../utils/instantLeagueApi';
import { calculateMatchPrediction, findTeamStats } from '../utils/predictionEngine';

function LeagueBadgeIcon({ id }: { id: CompetitionId }) {
  if (id === 'english_league') {
    return (
      <svg viewBox="0 0 24 16" className="w-5 h-3.5 rounded-[2px] shrink-0 shadow-xs" aria-hidden="true">
        <rect width="24" height="16" fill="#FFFFFF" />
        <rect x="10" width="4" height="16" fill="#CE1124" />
        <rect y="6" width="24" height="4" fill="#CE1124" />
      </svg>
    );
  }
  if (id === 'madagascar_league') {
    return (
      <svg viewBox="0 0 24 16" className="w-5 h-3.5 rounded-[2px] shrink-0 shadow-xs" aria-hidden="true">
        <rect width="8" height="16" fill="#FFFFFF" />
        <rect x="8" width="16" height="8" fill="#FC3D32" />
        <rect x="8" y="8" width="16" height="8" fill="#007E3A" />
      </svg>
    );
  }
  if (id === 'coupe_du_monde') {
    return <Globe className="w-4 h-4 text-sky-300 shrink-0" aria-hidden="true" />;
  }
  if (id === 'coupe_dafrique') {
    return <Trophy className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />;
  }
  return <Star className="w-4 h-4 text-amber-300 fill-amber-300 shrink-0" aria-hidden="true" />;
}

function FormBadgeIcon({ result }: { result: FormResult }) {
  if (result === 'V') {
    return (
      <span
        className="w-5 h-5 rounded-full bg-emerald-500 text-white inline-flex items-center justify-center shrink-0"
        title="Victoire"
      >
        <Check className="w-3 h-3 stroke-[3]" />
      </span>
    );
  }
  if (result === 'N') {
    return (
      <span
        className="w-5 h-5 rounded-full bg-slate-400 text-white inline-flex items-center justify-center shrink-0"
        title="Match Nul"
      >
        <Minus className="w-3 h-3 stroke-[3]" />
      </span>
    );
  }
  return (
    <span
      className="w-5 h-5 rounded-full bg-red-500 text-white inline-flex items-center justify-center shrink-0"
      title="Défaite"
    >
      <X className="w-3 h-3 stroke-[3]" />
    </span>
  );
}

function TeamCrest({ name, rank }: { name: string; rank: number }) {
  const letters = name
    .replace(/[^a-zA-Z0-9 ]/g, '')
    .trim()
    .split(/\s+/)
    .map((w) => w[0] || '')
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const palette = [
    'bg-red-600 text-white',
    'bg-sky-600 text-white',
    'bg-indigo-700 text-white',
    'bg-amber-600 text-white',
    'bg-emerald-700 text-white',
    'bg-slate-800 text-white',
  ];
  const colorClass = palette[(rank - 1) % palette.length];

  return (
    <span
      className={`w-6 h-6 rounded-full ${colorClass} text-[10px] font-extrabold inline-flex items-center justify-center shrink-0 tracking-tighter`}
      aria-hidden="true"
    >
      {letters || '#'}
    </span>
  );
}

function parseOddInput(raw: string, fallback: number): number {
  const num = Number.parseFloat(raw.replace(',', '.'));
  if (!Number.isFinite(num) || num < 1.01) return fallback;
  return Math.min(100, Number(num.toFixed(2)));
}

export function PredictionCalculator() {
  const [competition, setCompetition] = useState<CompetitionId>('english_league');
  const [bundlesByComp, setBundlesByComp] = useState<
    Partial<Record<CompetitionId, InstantLeagueBundle>>
  >({});
  const [loadingApi, setLoadingApi] = useState<boolean>(false);
  const [apiError, setApiError] = useState<boolean>(false);

  const [homeTeam, setHomeTeam] = useState<string>('');
  const [awayTeam, setAwayTeam] = useState<string>('');
  const [oddsHomeStr, setOddsHomeStr] = useState<string>('2.10');
  const [oddsDrawStr, setOddsDrawStr] = useState<string>('3.20');
  const [oddsAwayStr, setOddsAwayStr] = useState<string>('3.40');
  const [oddsAutoSynced, setOddsAutoSynced] = useState<boolean>(false);
  const [matchedRoundNum, setMatchedRoundNum] = useState<number | null>(null);

  const [analysisResult, setAnalysisResult] = useState<MatchPredictionResult | null>(null);
  const resultSectionRef = useRef<HTMLDivElement | null>(null);

  const liveBundle = bundlesByComp[competition] ?? null;

  const findScheduledFixture = useCallback(
    (bundle: InstantLeagueBundle | null, hTeam: string, aTeam: string): LiveMatchFixture | null => {
      if (!bundle || !hTeam || !aTeam) return null;
      return (
        bundle.allScheduledMatches.find(
          (m) => teamsMatch(m.homeTeam, hTeam) && teamsMatch(m.awayTeam, aTeam)
        ) ?? null
      );
    },
    []
  );

  const applySelectionFromBundle = useCallback(
    (bundle: InstantLeagueBundle, preferredHome?: string, preferredAway?: string) => {
      const firstFix = bundle.upcomingMatches[0] ?? bundle.allScheduledMatches[0];
      const nextHome =
        preferredHome && bundle.teams.some((t) => teamsMatch(t.fullName, preferredHome))
          ? preferredHome
          : firstFix?.homeTeam ?? bundle.teams[0]?.fullName ?? '';
      const nextAway =
        preferredAway && bundle.teams.some((t) => teamsMatch(t.fullName, preferredAway))
          ? preferredAway
          : firstFix?.awayTeam ??
            bundle.teams.find((t) => !teamsMatch(t.fullName, nextHome))?.fullName ??
            '';

      setHomeTeam(nextHome);
      setAwayTeam(nextAway);

      const fx = findScheduledFixture(bundle, nextHome, nextAway);
      if (fx) {
        setOddsHomeStr(fx.markets.odds1X2.home.toFixed(2));
        setOddsDrawStr(fx.markets.odds1X2.draw.toFixed(2));
        setOddsAwayStr(fx.markets.odds1X2.away.toFixed(2));
        setOddsAutoSynced(true);
        setMatchedRoundNum(fx.roundNumber);
      } else {
        setOddsAutoSynced(false);
        setMatchedRoundNum(null);
      }
    },
    [findScheduledFixture]
  );

  const loadLiveLeague = useCallback(
    async (comp: CompetitionId, force = false) => {
      if (!force && bundlesByComp[comp]) {
        applySelectionFromBundle(bundlesByComp[comp]!);
        return;
      }
      setLoadingApi(true);
      setApiError(false);
      try {
        const bundle = await fetchInstantLeagueBundle(comp);
        setBundlesByComp((prev) => ({ ...prev, [comp]: bundle }));
        applySelectionFromBundle(bundle);
      } catch {
        setApiError(true);
      } finally {
        setLoadingApi(false);
      }
    },
    [bundlesByComp, applySelectionFromBundle]
  );

  useEffect(() => {
    void loadLiveLeague(competition, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [competition]);

  const rankedTeams: TeamHistoricalStats[] = useMemo(() => {
    if (!liveBundle?.teams) return [];
    if (!liveBundle.rankingAvailable) {
      return [...liveBundle.teams];
    }
    return [...liveBundle.teams].sort(
      (a, b) =>
        b.points - a.points ||
        b.goalsFor - b.goalsAgainst - (a.goalsFor - a.goalsAgainst) ||
        b.goalsFor - a.goalsFor
    );
  }, [liveBundle]);

  const teamOptions = useMemo(() => {
    return [...rankedTeams].sort((a, b) => a.fullName.localeCompare(b.fullName, 'fr'));
  }, [rankedTeams]);

  const syncOddsForPair = useCallback(
    (nextHome: string, nextAway: string) => {
      const fx = findScheduledFixture(liveBundle, nextHome, nextAway);
      if (fx) {
        setOddsHomeStr(fx.markets.odds1X2.home.toFixed(2));
        setOddsDrawStr(fx.markets.odds1X2.draw.toFixed(2));
        setOddsAwayStr(fx.markets.odds1X2.away.toFixed(2));
        setOddsAutoSynced(true);
        setMatchedRoundNum(fx.roundNumber);
      } else {
        // Compute balanced fallback odds from ranking/strength when teams aren't paired in upcoming rounds
        const hStats = findTeamStats(nextHome, competition, rankedTeams);
        const aStats = findTeamStats(nextAway, competition, rankedTeams);
        if (hStats && aStats) {
          const preview = calculateMatchPrediction({
            competition,
            homeTeam: nextHome,
            awayTeam: nextAway,
            historicalWeight: 0.5,
            liveTeams: rankedTeams,
            liveResults: liveBundle?.recentResults,
          });
          setOddsHomeStr(preview.oddsHome.toFixed(2));
          setOddsDrawStr(preview.oddsDraw.toFixed(2));
          setOddsAwayStr(preview.oddsAway.toFixed(2));
        }
        setOddsAutoSynced(false);
        setMatchedRoundNum(null);
      }
    },
    [competition, findScheduledFixture, liveBundle, rankedTeams]
  );

  const handleCompetitionChange = (next: CompetitionId) => {
    if (next === competition) return;
    setCompetition(next);
    setAnalysisResult(null);
  };

  const handleHomeChange = (nextHome: string) => {
    let nextAway = awayTeam;
    if (teamsMatch(nextHome, awayTeam)) {
      nextAway = homeTeam;
      setAwayTeam(nextAway);
    }
    setHomeTeam(nextHome);
    syncOddsForPair(nextHome, nextAway);
  };

  const handleAwayChange = (nextAway: string) => {
    let nextHome = homeTeam;
    if (teamsMatch(homeTeam, nextAway)) {
      nextHome = awayTeam;
      setHomeTeam(nextHome);
    }
    setAwayTeam(nextAway);
    syncOddsForPair(nextHome, nextAway);
  };

  const handlePickLiveFixture = (fixtureId: string) => {
    const fx = liveBundle?.upcomingMatches.find((m) => String(m.id) === fixtureId);
    if (!fx) return;
    setHomeTeam(fx.homeTeam);
    setAwayTeam(fx.awayTeam);
    setOddsHomeStr(fx.markets.odds1X2.home.toFixed(2));
    setOddsDrawStr(fx.markets.odds1X2.draw.toFixed(2));
    setOddsAwayStr(fx.markets.odds1X2.away.toFixed(2));
    setOddsAutoSynced(true);
    setMatchedRoundNum(fx.roundNumber);
  };

  const handleOddsChange = (side: '1' | 'X' | '2', val: string) => {
    if (side === '1') setOddsHomeStr(val);
    else if (side === 'X') setOddsDrawStr(val);
    else setOddsAwayStr(val);
    setOddsAutoSynced(false);
  };

  const handlePredict = () => {
    if (!homeTeam || !awayTeam || !liveBundle) return;
    const oH = parseOddInput(oddsHomeStr, 2.2);
    const oD = parseOddInput(oddsDrawStr, 3.1);
    const oA = parseOddInput(oddsAwayStr, 3.3);
    const matchedFx = findScheduledFixture(liveBundle, homeTeam, awayTeam);

    const computed = calculateMatchPrediction({
      competition,
      homeTeam,
      awayTeam,
      oddsHome: oH,
      oddsDraw: oD,
      oddsAway: oA,
      historicalWeight: 0.4,
      liveMatchMarkets: matchedFx?.markets,
      liveTeams: liveBundle.teams,
      liveResults: liveBundle.recentResults,
      liveRoundNumber: matchedFx?.roundNumber ?? liveBundle.roundNumber,
    });

    setAnalysisResult(computed);

    // On mobile viewports, smoothly scroll the result into view
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setTimeout(() => {
        resultSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    }
  };

  const currentFixtureMatch = useMemo(
    () => findScheduledFixture(liveBundle, homeTeam, awayTeam),
    [findScheduledFixture, liveBundle, homeTeam, awayTeam]
  );

  const winnerDisplayPct = useMemo(() => {
    if (!analysisResult) return 0;
    if (typeof analysisResult.winnerConfidencePct === 'number') {
      return Math.round(analysisResult.winnerConfidencePct);
    }
    if (analysisResult.favoriteOutcome === '1') return Math.round(analysisResult.probHome);
    if (analysisResult.favoriteOutcome === '2') return Math.round(analysisResult.probAway);
    return Math.round(analysisResult.probDraw);
  }, [analysisResult]);

  const winnerSubtitle = useMemo(() => {
    if (!analysisResult) return '';
    if (analysisResult.favoriteOutcome === '1') return 'Victoire Domicile (1)';
    if (analysisResult.favoriteOutcome === '2') return 'Victoire Extérieur (2)';
    return 'Match Nul (X)';
  }, [analysisResult]);

  const isLowConfidenceWinner = winnerDisplayPct < 58;
  const isModerateConfidenceWinner = winnerDisplayPct >= 58 && winnerDisplayPct < 72;

  const top3ExactScores = analysisResult?.topExactScores.slice(0, 3) ?? [];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-start">
      {/* LEFT COLUMN: 3 Selector Cards + PRÉDIRE CTA */}
      <div className="lg:col-span-5 space-y-4 lg:sticky lg:top-20">
        {/* 1. CHOISIR LA LIGUE */}
        <section className="rounded-2xl bg-[#35050B] border border-[#61151E] p-4 sm:p-5 space-y-3.5 shadow-lg">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-rose-200">
              Choisir la ligue
            </h2>
            {liveBundle && (
              <span className="text-[11px] font-semibold text-rose-300/80 tabular-nums">
                Round {liveBundle.roundNumber}
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {LEAGUES_CONFIG.map((lg, idx) => {
              const isSelected = competition === lg.id;
              const isLastFull = idx === LEAGUES_CONFIG.length - 1;
              return (
                <button
                  key={lg.id}
                  type="button"
                  onClick={() => handleCompetitionChange(lg.id)}
                  className={`min-h-[48px] px-3 py-2.5 rounded-xl border text-xs sm:text-[13px] font-bold transition-all flex items-center justify-center gap-2 text-center cursor-pointer ${
                    isLastFull ? 'col-span-2' : ''
                  } ${
                    isSelected
                      ? 'bg-[#E51923] border-[#FF4D55] text-white shadow-md shadow-red-950/50'
                      : 'bg-[#220206] border-[#5D151E] text-rose-50 hover:bg-[#2E0409] hover:border-[#84222E]'
                  }`}
                >
                  <LeagueBadgeIcon id={lg.id} />
                  <span className="leading-tight">{lg.label}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* 2. CHOISIR LES ÉQUIPES */}
        <section className="rounded-2xl bg-[#35050B] border border-[#61151E] p-4 sm:p-5 space-y-3.5 shadow-lg">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-rose-200">
              Choisir les équipes
            </h2>
            {liveBundle && liveBundle.upcomingMatches.length > 0 && (
              <div className="relative">
                <select
                  aria-label="Choisir un match en direct du round"
                  value={currentFixtureMatch ? String(currentFixtureMatch.id) : ''}
                  onChange={(e) => handlePickLiveFixture(e.target.value)}
                  className="appearance-none min-h-[32px] pl-2.5 pr-6 py-1 rounded-lg bg-[#220206] border border-[#6E1B26] text-[11px] font-semibold text-rose-200 focus:outline-none focus:border-rose-400 cursor-pointer max-w-[175px] truncate"
                >
                  <option value="" disabled>
                    Matchs du Round {liveBundle.roundNumber}
                  </option>
                  {liveBundle.upcomingMatches.map((m) => (
                    <option key={String(m.id)} value={String(m.id)}>
                      {m.homeTeam} vs {m.awayTeam}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-3 h-3 text-rose-300 pointer-events-none absolute right-2 top-1/2 -translate-y-1/2" />
              </div>
            )}
          </div>

          {apiError && !liveBundle ? (
            <div className="p-3.5 rounded-xl bg-[#220206] border border-red-500/60 text-xs text-rose-100 space-y-2.5">
              <p className="font-semibold">
                Impossible de charger les équipes depuis l'API Bet261.
              </p>
              <button
                type="button"
                onClick={() => void loadLiveLeague(competition, true)}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-[#E51923] hover:bg-[#F32832] text-white font-bold text-xs cursor-pointer"
              >
                Réessayer
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {/* Équipe 1 (Domicile) */}
              <div className="relative">
                <select
                  aria-label="Équipe 1 (Domicile)"
                  value={homeTeam}
                  disabled={loadingApi || teamOptions.length === 0}
                  onChange={(e) => handleHomeChange(e.target.value)}
                  className="w-full appearance-none min-h-[48px] pl-4 pr-8 py-2.5 rounded-full bg-[#220206] border-2 border-dashed border-[#8E2B37] focus:border-rose-400 focus:outline-none text-xs sm:text-sm font-bold text-white truncate cursor-pointer disabled:opacity-60"
                >
                  {teamOptions.length === 0 ? (
                    <option value="">Chargement...</option>
                  ) : (
                    teamOptions.map((t) => (
                      <option key={`h-${t.id}`} value={t.fullName} className="bg-[#220206] text-white">
                        {t.fullName}
                      </option>
                    ))
                  )}
                </select>
                <ChevronDown className="w-4 h-4 text-rose-200 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
              </div>

              {/* Équipe 2 (Extérieur) */}
              <div className="relative">
                <select
                  aria-label="Équipe 2 (Extérieur)"
                  value={awayTeam}
                  disabled={loadingApi || teamOptions.length === 0}
                  onChange={(e) => handleAwayChange(e.target.value)}
                  className="w-full appearance-none min-h-[48px] pl-4 pr-8 py-2.5 rounded-full bg-[#220206] border-2 border-dashed border-[#8E2B37] focus:border-rose-400 focus:outline-none text-xs sm:text-sm font-bold text-white truncate cursor-pointer disabled:opacity-60"
                >
                  {teamOptions.length === 0 ? (
                    <option value="">Chargement...</option>
                  ) : (
                    teamOptions.map((t) => (
                      <option key={`a-${t.id}`} value={t.fullName} className="bg-[#220206] text-white">
                        {t.fullName}
                      </option>
                    ))
                  )}
                </select>
                <ChevronDown className="w-4 h-4 text-rose-200 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
              </div>
            </div>
          )}
        </section>

        {/* 3. COTE 1 X 2 */}
        <section className="rounded-2xl bg-[#35050B] border border-[#61151E] p-4 sm:p-5 space-y-3.5 shadow-lg">
          <h2 className="text-xs font-bold uppercase tracking-wider text-rose-200">
            Cote 1 X 2
          </h2>

          <div className="grid grid-cols-3 gap-2.5">
            <div className="space-y-1.5 text-center">
              <label htmlFor="cote-1" className="block text-xs font-bold text-rose-100">
                1
              </label>
              <input
                id="cote-1"
                type="text"
                inputMode="decimal"
                value={oddsHomeStr}
                onChange={(e) => handleOddsChange('1', e.target.value)}
                className="w-full min-h-[46px] px-2 rounded-full bg-[#220206] border border-[#842632] focus:border-rose-400 focus:outline-none text-center text-sm sm:text-base font-bold text-white tabular-nums"
              />
            </div>

            <div className="space-y-1.5 text-center">
              <label htmlFor="cote-x" className="block text-xs font-bold text-rose-100">
                X
              </label>
              <input
                id="cote-x"
                type="text"
                inputMode="decimal"
                value={oddsDrawStr}
                onChange={(e) => handleOddsChange('X', e.target.value)}
                className="w-full min-h-[46px] px-2 rounded-full bg-[#220206] border border-[#842632] focus:border-rose-400 focus:outline-none text-center text-sm sm:text-base font-bold text-white tabular-nums"
              />
            </div>

            <div className="space-y-1.5 text-center">
              <label htmlFor="cote-2" className="block text-xs font-bold text-rose-100">
                2
              </label>
              <input
                id="cote-2"
                type="text"
                inputMode="decimal"
                value={oddsAwayStr}
                onChange={(e) => handleOddsChange('2', e.target.value)}
                className="w-full min-h-[46px] px-2 rounded-full bg-[#220206] border border-[#842632] focus:border-rose-400 focus:outline-none text-center text-sm sm:text-base font-bold text-white tabular-nums"
              />
            </div>
          </div>

          <div className="flex items-center justify-center gap-1.5 pt-0.5 text-xs">
            {oddsAutoSynced ? (
              <>
                <span className="w-4 h-4 rounded-sm bg-emerald-500 text-white inline-flex items-center justify-center shrink-0">
                  <Check className="w-3 h-3 stroke-[3]" />
                </span>
                <span className="text-rose-100/90 font-medium">
                  Cotes prises automatiquement sur le bet
                  {matchedRoundNum ? ` (Round ${matchedRoundNum})` : ''}
                </span>
              </>
            ) : (
              <span className="text-rose-200/75 font-medium text-center">
                Cotes personnalisées — calcul basé sur classement + cotes
              </span>
            )}
          </div>
        </section>

        {/* PRIMARY CTA: PRÉDIRE */}
        <button
          type="button"
          onClick={handlePredict}
          disabled={!homeTeam || !awayTeam || loadingApi}
          className="w-full min-h-[54px] px-6 py-3.5 rounded-2xl bg-[#E51923] hover:bg-[#F32832] active:scale-[0.99] text-white text-base font-extrabold tracking-wide uppercase inline-flex items-center justify-center gap-2.5 shadow-lg shadow-red-950/60 transition-all cursor-pointer disabled:opacity-50"
        >
          <Flame className="w-5 h-5 text-amber-300 fill-amber-300" />
          <span>Prédire</span>
          <Flame className="w-5 h-5 text-amber-300 fill-amber-300" />
        </button>
      </div>

      {/* RIGHT COLUMN: PREDICTION RESULT + CLASSEMENT TABLE */}
      <div ref={resultSectionRef} className="lg:col-span-7 space-y-4">
        {/* RESULT CARD */}
        <section className="rounded-2xl bg-[#35050B] border border-[#61151E] p-4 sm:p-5 space-y-4 shadow-lg">
          {!analysisResult ? (
            <div className="py-8 text-center space-y-2.5">
              <div className="text-base sm:text-lg font-bold text-white">
                {homeTeam && awayTeam ? `${homeTeam} vs ${awayTeam}` : 'Prêt pour la prédiction'}
              </div>
              <p className="text-xs sm:text-sm text-rose-200/80 max-w-md mx-auto">
                Vérifiez les équipes et les cotes 1 X 2 puis appuyez sur{' '}
                <span className="font-bold text-white">PRÉDIRE</span> pour afficher le vainqueur,
                les 3 meilleurs scores exacts et la fiabilité calculée sur l'API.
              </p>
            </div>
          ) : (
            <>
              {/* Match Title */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-lg sm:text-xl font-extrabold text-white tracking-tight">
                  {analysisResult.homeTeam}{' '}
                  <span className="text-rose-300/80 font-semibold">vs</span>{' '}
                  {analysisResult.awayTeam}
                </h3>
                <span className="text-[11px] font-bold text-rose-200 bg-[#220206] border border-[#6E1A24] px-2.5 py-1 rounded-lg tabular-nums">
                  {getLeagueLabel(analysisResult.competition)} ·{' '}
                  {analysisResult.oddsHome.toFixed(2)} / {analysisResult.oddsDraw.toFixed(2)} /{' '}
                  {analysisResult.oddsAway.toFixed(2)}
                </span>
              </div>

              {/* VAINQUEUR OU MATCH NUL */}
              <div className="rounded-xl bg-[#290409] border border-[#6A1923] p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-rose-200">
                    <Trophy className="w-4 h-4 text-amber-400 shrink-0" />
                    <span>Vainqueur ou Match Nul</span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="text-lg sm:text-xl font-extrabold text-white truncate">
                      {analysisResult.favoriteLabel}
                    </div>
                    <div className="text-xs font-medium text-rose-200/80 mt-0.5 tabular-nums">
                      {winnerSubtitle} · Cote {analysisResult.favoriteOdds.toFixed(2)}
                    </div>
                  </div>
                  <div
                    className={`text-3xl sm:text-4xl font-extrabold tabular-nums shrink-0 ${
                      !isLowConfidenceWinner && !isModerateConfidenceWinner
                        ? 'text-emerald-400'
                        : 'text-white'
                    }`}
                  >
                    {winnerDisplayPct}%
                  </div>
                </div>

                <div className="pt-1 flex items-center gap-2 text-xs font-semibold">
                  {isLowConfidenceWinner ? (
                    <>
                      <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                      <span className="text-amber-300">
                        Pas assez sûr pour ce match · DC {analysisResult.doubleChanceLabel} (
                        {Math.round(analysisResult.doubleChanceProb)}%)
                      </span>
                    </>
                  ) : isModerateConfidenceWinner ? (
                    <>
                      <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" />
                      <span className="text-amber-200">
                        Signal modéré · Double Chance {analysisResult.doubleChanceLabel} (
                        {Math.round(analysisResult.doubleChanceProb)}%)
                      </span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span className="text-emerald-300">
                        Favori API solide ({winnerDisplayPct}%) · DC {analysisResult.doubleChanceLabel} (
                        {Math.round(analysisResult.doubleChanceProb)}%)
                      </span>
                    </>
                  )}
                </div>
              </div>

              {/* SCORE EXACT (Top 3) */}
              <div className="space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-rose-200">
                  <Target className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>Score Exact</span>
                </div>

                <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
                  {top3ExactScores.map((sc, idx) => {
                    const isFirst = idx === 0;
                    return (
                      <div
                        key={`${sc.homeGoals}-${sc.awayGoals}`}
                        className={`rounded-xl p-3 sm:p-3.5 text-center border transition-colors ${
                          isFirst
                            ? 'bg-[#250409] border-2 border-emerald-500 shadow-sm shadow-emerald-950/50'
                            : 'bg-[#270308] border-[#61151E]'
                        }`}
                      >
                        <div className="text-lg sm:text-xl font-extrabold text-white tabular-nums tracking-tight">
                          {sc.homeGoals} - {sc.awayGoals}
                        </div>
                        <div
                          className={`mt-1 text-xs sm:text-sm font-bold tabular-nums ${
                            isFirst ? 'text-emerald-400' : 'text-rose-200/80'
                          }`}
                        >
                          {Math.round(sc.probability)}%
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* TOTAL DE BUTS ASSURÉ (API Bet261 30087 & 30090) */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-rose-200">
                    <BarChart3 className="w-4 h-4 text-amber-400 shrink-0" />
                    <span>Total de Buts Assuré (API)</span>
                  </div>
                  <span className="text-[11px] font-bold text-emerald-300 tabular-nums">
                    O1.5: {Math.round(analysisResult.over15Prob)}% · O2.5:{' '}
                    {Math.round(analysisResult.over25Prob)}%
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                  {/* Ligne Assurée (+/-) */}
                  <div className="sm:col-span-6 rounded-xl bg-[#250409] border-2 border-emerald-500 p-3 sm:p-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                        Option Assurée (+/-)
                      </div>
                      <div className="text-sm sm:text-base font-extrabold text-white mt-0.5 truncate">
                        {analysisResult.assuredGoalLineLabel ?? analysisResult.overUnderCall}
                      </div>
                    </div>
                    <div className="text-xl sm:text-2xl font-extrabold text-emerald-400 tabular-nums shrink-0">
                      {Math.round(
                        analysisResult.assuredGoalLineProb ??
                          (analysisResult.overUnderCall === 'OVER 2.5'
                            ? analysisResult.over25Prob
                            : analysisResult.under25Prob)
                      )}
                      %
                    </div>
                  </div>

                  {/* Top 2 Total Exact (API 30090) */}
                  <div className="sm:col-span-6 grid grid-cols-2 gap-2.5">
                    {analysisResult.totalGoalsBreakdown.slice(0, 2).map((tg, idx) => (
                      <div
                        key={`tg-${tg.goals}`}
                        className={`rounded-xl p-3 text-center border ${
                          idx === 0
                            ? 'bg-[#250409] border-amber-400/70'
                            : 'bg-[#270308] border-[#61151E]'
                        }`}
                      >
                        <div className="text-[10px] font-bold uppercase text-rose-200/80">
                          Choix #{idx + 1}
                        </div>
                        <div className="text-base sm:text-lg font-extrabold text-white tabular-nums mt-0.5">
                          {tg.goals} {tg.goals <= 1 ? 'but' : 'buts'}
                        </div>
                        <div
                          className={`text-xs font-bold tabular-nums ${
                            idx === 0 ? 'text-amber-300' : 'text-rose-200/80'
                          }`}
                        >
                          {Math.round(tg.probability)}%
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Secondary API Markets Summary Strip */}
              <div className="grid grid-cols-3 gap-2 pt-0.5 text-center">
                <div className="rounded-lg bg-[#250409] border border-[#58131B] px-2.5 py-2">
                  <div className="text-[10px] font-semibold uppercase text-rose-200/75">
                    Over / Under 2.5
                  </div>
                  <div className="text-xs font-bold text-white tabular-nums mt-0.5">
                    {analysisResult.overUnderCall} (
                    {Math.round(
                      analysisResult.overUnderCall === 'OVER 2.5'
                        ? analysisResult.over25Prob
                        : analysisResult.under25Prob
                    )}
                    %)
                  </div>
                </div>
                <div className="rounded-lg bg-[#250409] border border-[#58131B] px-2.5 py-2">
                  <div className="text-[10px] font-semibold uppercase text-rose-200/75">
                    G / NG
                  </div>
                  <div className="text-xs font-bold text-white tabular-nums mt-0.5">
                    {analysisResult.ggCall}
                  </div>
                </div>
                <div className="rounded-lg bg-[#250409] border border-[#58131B] px-2.5 py-2">
                  <div className="text-[10px] font-semibold uppercase text-rose-200/75">
                    Fiabilité API
                  </div>
                  <div className="text-xs font-bold text-emerald-400 tabular-nums mt-0.5">
                    {analysisResult.confidenceScore.toFixed(1)}%
                  </div>
                </div>
              </div>

              {/* Disclaimer */}
              <p className="text-[11px] text-center text-rose-200/70 pt-0.5">
                Calcul basé sur le classement et les cotes. Aucun pari n'est garanti à 100 %.
              </p>
            </>
          )}
        </section>

        {/* CLASSEMENT CARD (Dark header + Clean White Standings Table) */}
        <section className="rounded-2xl overflow-hidden border border-[#61151E] shadow-lg bg-white text-slate-900">
          {/* Dark Crimson Card Header */}
          <div className="bg-[#35050B] px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 border-b border-[#5D151E]">
            <div className="min-w-0">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-rose-100">
                Classement
              </h2>
              <p className="text-xs text-rose-200/80 truncate mt-0.5">
                {getLeagueLabel(competition)} • en direct du bet
              </p>
            </div>

            <button
              type="button"
              onClick={() => void loadLiveLeague(competition, true)}
              disabled={loadingApi}
              aria-label="Actualiser le classement en direct"
              className="w-11 h-11 rounded-xl bg-[#E51923] hover:bg-[#F32832] text-white inline-flex items-center justify-center shrink-0 transition-colors cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-5 h-5 ${loadingApi ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {/* White Table Body */}
          {loadingApi && rankedTeams.length === 0 ? (
            <div className="py-10 px-4 text-center text-xs text-slate-500">
              Chargement du classement en direct...
            </div>
          ) : rankedTeams.length === 0 ? (
            <div className="py-10 px-4 text-center text-xs text-slate-500">
              Aucune donnée de classement disponible pour cette ligue.
            </div>
          ) : (
            <div className="overflow-x-auto max-h-[460px] overflow-y-auto">
              {!liveBundle?.rankingAvailable && (
                <div className="px-4 py-2 bg-amber-50 border-b border-amber-200 text-[11px] font-medium text-amber-900">
                  Classement officiel non encore publié pour ce tour — équipes classées par indice de force des cotes live.
                </div>
              )}
              <table className="w-full text-left border-collapse">
                <thead className="sticky top-0 bg-slate-50/95 backdrop-blur-xs border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                  <tr>
                    <th className="py-2.5 pl-4 pr-2 w-10">#</th>
                    <th className="py-2.5 px-2">Équipe</th>
                    <th className="py-2.5 px-2 text-right w-14">Pts</th>
                    <th className="py-2.5 pl-2 pr-4 text-right w-36">Historique</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs sm:text-[13px]">
                  {rankedTeams.map((team, idx) => {
                    const rank = idx + 1;
                    const isHomeSelected = Boolean(homeTeam && teamsMatch(team.fullName, homeTeam));
                    const isAwaySelected = Boolean(awayTeam && teamsMatch(team.fullName, awayTeam));
                    const isHighlighted = isHomeSelected || isAwaySelected;
                    return (
                      <tr
                        key={team.id}
                        className={
                          isHighlighted
                            ? 'bg-rose-50/90 font-semibold'
                            : 'hover:bg-slate-50/80 transition-colors'
                        }
                      >
                        <td className="py-3 pl-4 pr-2 text-slate-500 font-semibold tabular-nums">
                          {rank}
                        </td>
                        <td className="py-3 px-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <TeamCrest name={team.fullName} rank={rank} />
                            <span className="font-semibold text-slate-900 truncate">
                              {team.fullName}
                            </span>
                            {isHomeSelected && (
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-red-600 text-white shrink-0">
                                1
                              </span>
                            )}
                            {isAwaySelected && (
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-800 text-white shrink-0">
                                2
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-2 text-right font-bold text-slate-900 tabular-nums">
                          {liveBundle?.rankingAvailable ? team.points : '-'}
                        </td>
                        <td className="py-3 pl-2 pr-4">
                          <div className="flex items-center justify-end gap-1">
                            {team.form.length > 0 ? (
                              team.form.slice(-5).map((res, rIdx) => (
                                <FormBadgeIcon key={`${team.id}-f-${rIdx}`} result={res} />
                              ))
                            ) : (
                              <span className="text-[11px] text-slate-400">En direct</span>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
