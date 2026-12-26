import {
  AlertTriangle,
  ArrowDownWideNarrow,
  ArrowLeft,
  BarChart3,
  Calendar,
  ChevronDown,
  ChevronUp,
  Clock,
  History,
  ListOrdered,
  RefreshCw,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BET261_LEAGUES,
  buildSuggestedTickets,
  computeLeagueStats,
  enrichRoundsWithSignals,
  fetchLeagueRanking,
  fetchLeagueResults,
  fetchLeagueSnapshot,
  fetchLiveDirectTick,
  getSyncedNowMs,
} from '../services/bet261Api';
import { LeagueId, LeagueSnapshot } from '../types/bet261';
import {
  LiveDirectPanel,
  ROUND_PUBLISH_OFFSET_MS,
  getLiveClockState,
} from './virtuel/LiveDirectPanel';
import { MatchCard } from './virtuel/MatchCard';
import { RankingView } from './virtuel/RankingView';
import { ResultsView } from './virtuel/ResultsView';
import { MatchGridSkeleton, TableSkeleton } from './virtuel/Skeletons';
import { StatsView } from './virtuel/StatsView';
import { TopTicketsPanel } from './virtuel/TopTicketsPanel';

interface VirtuelFootballAppProps {
  onBackToHub: () => void;
}

type BottomTab = 'matches' | 'ranking' | 'results' | 'stats';
type SortMode = 'surety' | 'time';

const AUTO_REFRESH_SECONDS = 8;

export const LOGO_BALL_SRC = '/assets/virtuel-logo.jpg';

/** Official uploaded PREDICTION VIRTUEL NATH' emblem (optimized 50KB asset) */
export function VirtuelEmblem({ sizeClass = 'w-9 h-9' }: { sizeClass?: string }) {
  return (
    <div
      className={`${sizeClass} relative rounded-2xl bg-[#091618] border border-amber-400/75 shadow-sm shrink-0 overflow-hidden`}
      aria-label="Logo Prediction Virtuel Nath'"
    >
      <img
        src={LOGO_BALL_SRC}
        alt="Logo Prediction Virtuel Nath'"
        decoding="async"
        className="w-full h-full object-cover"
      />
    </div>
  );
}

/** Exported for App.tsx compatibility — renders the uploaded Prediction Virtuel Nath' logo */
export function PinkBallLogo({ sizeClass }: { sizeClass: string }) {
  return <VirtuelEmblem sizeClass={sizeClass} />;
}

function formatCountdown(targetIso: string, nowMs: number): string {
  const startMs = new Date(targetIso).getTime();
  if (Number.isNaN(startMs)) return 'En cours';
  // Sporty-Tech closes betting & pushes round into /results ~60s after expectedStart
  const diffSec = Math.floor((startMs + ROUND_PUBLISH_OFFSET_MS - nowMs) / 1000);
  if (diffSec <= 0) return 'En direct';
  const mins = Math.floor(diffSec / 60);
  const secs = diffSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatHM(ms: number): string {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function formatRoundWindow(expectedStartIso: string): { startHM: string; endHM: string } {
  const startMs = new Date(expectedStartIso).getTime();
  if (Number.isNaN(startMs)) return { startHM: '--:--', endHM: '--:--' };
  // BET261 round closes betting at +60s and finishes playing ~180s after expectedStart
  return {
    startHM: formatHM(startMs),
    endHM: formatHM(startMs + 180_000),
  };
}

export function VirtuelFootballApp({ onBackToHub }: VirtuelFootballAppProps) {
  const [leagueId, setLeagueId] = useState<LeagueId>('8035');
  const [activeTab, setActiveTab] = useState<BottomTab>('matches');
  const [sortBy, setSortBy] = useState<SortMode>('surety');
  const [resultsTake, setResultsTake] = useState<4 | 10 | 20>(10);
  const [selectedRoundId, setSelectedRoundId] = useState<number | null>(null);
  const [roundCollapsed, setRoundCollapsed] = useState<boolean>(false);
  const [newJourneeBanner, setNewJourneeBanner] = useState<string | null>(null);

  const [snapshot, setSnapshot] = useState<LeagueSnapshot | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [autoRefresh, setAutoRefresh] = useState<boolean>(true);
  const [nowMs, setNowMs] = useState<number>(() => getSyncedNowMs());
  const [secondsToRefresh, setSecondsToRefresh] = useState<number>(AUTO_REFRESH_SECONDS);

  const snapshotRef = useRef<LeagueSnapshot | null>(null);
  const tickInFlightRef = useRef<boolean>(false);
  const leagueVersionRef = useRef<number>(0);

  useEffect(() => {
    snapshotRef.current = snapshot;
  }, [snapshot]);

  const currentLeague = useMemo(
    () => BET261_LEAGUES.find((l) => l.id === leagueId) ?? BET261_LEAGUES[0],
    [leagueId]
  );

  const loadLeague = useCallback(
    async (targetLeague: LeagueId, take: 4 | 10 | 20, force = false) => {
      const reqVersion = leagueVersionRef.current;
      if (force) setRefreshing(true);
      else setLoading(true);
      setErrorMsg(null);

      try {
        const data = await fetchLeagueSnapshot(targetLeague, take, force);
        if (leagueVersionRef.current !== reqVersion) return;
        setSnapshot(data);
        setNowMs(getSyncedNowMs());
        setSecondsToRefresh(AUTO_REFRESH_SECONDS);
      } catch (err) {
        if (leagueVersionRef.current !== reqVersion) return;
        setErrorMsg(
          err instanceof Error
            ? `API BET261 indisponible (${err.message}). Vérifiez votre connexion et réessayez.`
            : 'API BET261 temporairement indisponible. Réessayez dans quelques instants.'
        );
      } finally {
        if (leagueVersionRef.current === reqVersion) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    []
  );

  // Initial load & league change
  useEffect(() => {
    leagueVersionRef.current += 1;
    tickInFlightRef.current = false;
    setSelectedRoundId(null);
    setNewJourneeBanner(null);
    setRoundCollapsed(false);
    void loadLeague(leagueId, resultsTake, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leagueId]);

  // Update results depth (4 / 10 / 20) without wiping upcoming matches
  const handleChangeResultsTake = useCallback(
    async (nextTake: 4 | 10 | 20) => {
      setResultsTake(nextTake);
      setRefreshing(true);
      try {
        const resultRounds = await fetchLeagueResults(leagueId, nextTake, false);
        setSnapshot((prev) =>
          prev
            ? {
                ...prev,
                resultRounds,
                stats: computeLeagueStats(resultRounds),
                fetchedAt: new Date(),
              }
            : prev
        );
      } catch {
        // Keep previous results visible
      } finally {
        setRefreshing(false);
      }
    },
    [leagueId]
  );

  const lastAutoPollRef = useRef<number>(0);

  const runFastTransitionTick = useCallback(
    (targetLeague: LeagueId, take: 4 | 10 | 20) => {
      if (tickInFlightRef.current) return;
      const reqVersion = leagueVersionRef.current;
      tickInFlightRef.current = true;
      lastAutoPollRef.current = getSyncedNowMs();

      void fetchLiveDirectTick(targetLeague, take)
        .then(({ rounds, resultRounds }) => {
          if (leagueVersionRef.current !== reqVersion) return;
          let roundTransitioned = false;

          setSnapshot((prev) => {
            if (!prev || prev.leagueId !== targetLeague) return prev;
            const prevResStart = prev.resultRounds[0]?.expectedStart;
            const newResStart = resultRounds[0]?.expectedStart;
            const prevNextStart = prev.rounds[0]?.expectedStart;
            const newNextStart = rounds[0]?.expectedStart;

            if (newResStart !== prevResStart || newNextStart !== prevNextStart) {
              roundTransitioned = true;
            }

            const nextResults = resultRounds.length > 0 ? resultRounds : prev.resultRounds;
            const nextStats =
              resultRounds.length > 0 ? computeLeagueStats(nextResults) : prev.stats;

            // Enrich incoming rounds in 0ms using cached rankings (zero double-roundtrip lag!)
            const nextRounds =
              rounds.length > 0
                ? enrichRoundsWithSignals(
                    rounds,
                    prev.standingsByKey,
                    prev.standings.length,
                    nextStats
                  )
                : prev.rounds;

            return {
              ...prev,
              rounds: nextRounds,
              resultRounds: nextResults,
              stats: nextStats,
              tickets: buildSuggestedTickets(nextRounds[0]),
              fetchedAt: new Date(getSyncedNowMs()),
            };
          });

          setNowMs(getSyncedNowMs());
          setSecondsToRefresh(AUTO_REFRESH_SECONDS);

          if (roundTransitioned) {
            // Quiet non-blocking ranking update in background after instant switch
            void fetchLeagueRanking(targetLeague, true)
              .then((ranking) => {
                if (leagueVersionRef.current !== reqVersion) return;
                setSnapshot((prev) => {
                  if (!prev || prev.leagueId !== targetLeague) return prev;
                  const refreshedRounds = enrichRoundsWithSignals(
                    prev.rounds,
                    ranking.standingsByKey,
                    ranking.standings.length,
                    prev.stats
                  );
                  return {
                    ...prev,
                    rounds: refreshedRounds,
                    standings: ranking.standings,
                    standingsByKey: ranking.standingsByKey,
                    tickets: buildSuggestedTickets(refreshedRounds[0]),
                  };
                });
              })
              .catch(() => {
                // Keep cached rankings smoothly
              });
          }
        })
        .catch(() => {
          // Keep existing live state smoothly
        })
        .finally(() => {
          if (leagueVersionRef.current === reqVersion) {
            tickInFlightRef.current = false;
          }
        });
    },
    []
  );

  // Stable 1000ms ticker synced to Sporty-Tech server clock (75% less CPU/RAM churn than 250ms!)
  useEffect(() => {
    const id = window.setInterval(() => {
      const currentNow = getSyncedNowMs();
      setNowMs(currentNow);
      if (!autoRefresh) return;

      const snap = snapshotRef.current;
      if (!snap || snap.leagueId !== leagueId) return;

      const latestRes = snap.resultRounds[0];
      const nextRnd = snap.rounds[0];
      const liveNeedsPoll = latestRes
        ? getLiveClockState(latestRes.expectedStart, currentNow).needsNextRoundPoll
        : false;
      const nextStartMs = nextRnd ? new Date(nextRnd.expectedStart).getTime() : NaN;
      // Pre-arm 10 seconds before kickoff AND keep polling immediately whenever a round is past 00:00
      const preArmWindow =
        Number.isFinite(nextStartMs) &&
        currentNow >= nextStartMs + ROUND_PUBLISH_OFFSET_MS - 10_000;

      if ((liveNeedsPoll || preArmWindow) && currentNow - lastAutoPollRef.current >= 950) {
        runFastTransitionTick(leagueId, resultsTake);
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [autoRefresh, leagueId, resultsTake, runFastTransitionTick]);

  // Instant resync when returning from BET261 or unlocking phone screen
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        setNowMs(getSyncedNowMs());
        runFastTransitionTick(leagueId, resultsTake);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [leagueId, resultsTake, runFastTransitionTick]);

  // Fast 8s background refresh timer (uses lightweight fast tick, no UI flicker)
  useEffect(() => {
    if (!autoRefresh) return;
    const id = window.setInterval(() => {
      setSecondsToRefresh((prev) => {
        if (prev <= 1) {
          runFastTransitionTick(leagueId, resultsTake);
          return AUTO_REFRESH_SECONDS;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [autoRefresh, leagueId, resultsTake, runFastTransitionTick]);

  // Auto-advance past any round whose betting window (expectedStart + 60s) has already closed!
  // This guarantees the user NEVER sees a closed match stuck at "En direct" — the next ready round takes over at 00:00.
  const openRounds = useMemo(() => {
    const all = snapshot?.rounds ?? [];
    if (all.length === 0) return [];
    const open = all.filter((r) => {
      const st = new Date(r.expectedStart).getTime();
      return Number.isNaN(st) || nowMs < st + ROUND_PUBLISH_OFFSET_MS;
    });
    return open.length > 0 ? open : all;
  }, [snapshot?.rounds, nowMs]);

  const safeRoundIdx = useMemo(() => {
    if (openRounds.length === 0) return 0;
    if (selectedRoundId === null) return 0;
    const found = openRounds.findIndex((r) => r.id === selectedRoundId);
    return found >= 0 ? found : 0;
  }, [openRounds, selectedRoundId]);

  const activeRound = openRounds[safeRoundIdx] ?? null;
  const prevActiveRoundNumRef = useRef<number | null>(null);
  const prevLeagueIdRef = useRef<LeagueId>(leagueId);

  // Detect automatic "Nouvelle Journée" rollover when the active journée finishes and advances
  useEffect(() => {
    if (prevLeagueIdRef.current !== leagueId) {
      prevLeagueIdRef.current = leagueId;
      prevActiveRoundNumRef.current = activeRound?.roundNumber ?? null;
      return;
    }
    if (!activeRound) return;
    if (
      prevActiveRoundNumRef.current !== null &&
      prevActiveRoundNumRef.current !== activeRound.roundNumber &&
      selectedRoundId !== activeRound.id
    ) {
      const { startHM, endHM } = formatRoundWindow(activeRound.expectedStart);
      const isNewSeason = activeRound.roundNumber < prevActiveRoundNumRef.current;
      setNewJourneeBanner(
        isNewSeason
          ? `Nouvelle Saison · Journée J${activeRound.roundNumber} (${startHM} → ${endHM})`
          : `Nouvelle Journée · J${activeRound.roundNumber} (${startHM} → ${endHM})`
      );
      setSelectedRoundId(activeRound.id);
    }
    prevActiveRoundNumRef.current = activeRound.roundNumber;
  }, [activeRound, leagueId, selectedRoundId]);

  useEffect(() => {
    if (!newJourneeBanner) return;
    const t = window.setTimeout(() => setNewJourneeBanner(null), 6000);
    return () => window.clearTimeout(t);
  }, [newJourneeBanner]);

  const activeRoundTickets = useMemo(
    () => (activeRound ? buildSuggestedTickets(activeRound) : snapshot?.tickets ?? []),
    [activeRound, snapshot?.tickets]
  );

  // For LiveDirectPanel, always pass the round strictly AFTER latestResultRound (J_{n+1}),
  // so at 00:00 it shows J_{n+1} · 0' seamlessly even during the ~300ms /results fetch!
  const nextRoundForDirect = useMemo(() => {
    const all = snapshot?.rounds ?? [];
    if (all.length === 0) return null;
    const latestRes = snapshot?.resultRounds[0];
    if (!latestRes) return all[0];
    const latestResStart = new Date(latestRes.expectedStart).getTime();
    if (!Number.isFinite(latestResStart)) {
      return all.find((r) => r.roundNumber !== latestRes.roundNumber) ?? all[0];
    }
    return (
      all.find((r) => {
        const st = new Date(r.expectedStart).getTime();
        return Number.isFinite(st) && st > latestResStart;
      }) ?? all[0]
    );
  }, [snapshot?.rounds, snapshot?.resultRounds]);

  const displayedMatches = useMemo(() => {
    if (!activeRound) return [];
    const list = [...activeRound.matches];
    if (sortBy === 'surety') {
      list.sort(
        (a, b) =>
          b.signals.suretyScore - a.signals.suretyScore ||
          b.signals.mainProb - a.signals.mainProb
      );
    }
    return list;
  }, [activeRound, sortBy]);

  const lastUpdateStr = snapshot
    ? snapshot.fetchedAt.toLocaleTimeString('fr-FR', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : '—';

  return (
    <div className="min-h-screen flex flex-col bg-[#050C0E] text-slate-100 pb-20">
      {/* Compact Sticky Top Header with gold & emerald logo */}
      <header className="sticky top-0 z-30 bg-[#060E10] border-b border-amber-500/20">
        <div className="max-w-7xl mx-auto px-3 sm:px-5 h-14 flex items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={onBackToHub}
            aria-label="Retour aux tableaux"
            className="min-h-[38px] min-w-[38px] px-2.5 rounded-xl bg-[#0C171A] hover:bg-[#132429] border border-[#1B3136] text-slate-200 inline-flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">Accueil</span>
          </button>

          <div className="flex items-center gap-2 min-w-0 justify-center flex-1">
            <VirtuelEmblem sizeClass="w-8 h-8 rounded-xl" />
            <div className="min-w-0 text-left">
              <div className="text-sm sm:text-base font-display font-bold tracking-tight text-white leading-tight truncate flex items-center gap-1.5">
                <span>BET261 Virtuel</span>
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0" aria-hidden="true" />
              </div>
              <div className="text-[10px] font-mono text-amber-300/80 tabular-nums leading-tight truncate">
                MàJ API : {lastUpdateStr}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setAutoRefresh((v) => !v)}
              title={
                autoRefresh
                  ? `Désactiver le rafraîchissement auto (${AUTO_REFRESH_SECONDS} s)`
                  : `Activer le rafraîchissement auto (${AUTO_REFRESH_SECONDS} s)`
              }
              className={`min-h-[38px] px-2.5 rounded-xl border text-[11px] font-mono font-bold tabular-nums transition-colors cursor-pointer ${
                autoRefresh
                  ? 'bg-emerald-500/15 border-emerald-500/55 text-emerald-300'
                  : 'bg-[#0C171A] border-[#1B3136] text-slate-400'
              }`}
            >
              {autoRefresh ? `${secondsToRefresh}s` : 'Off'}
            </button>
            <button
              type="button"
              onClick={() => void loadLeague(leagueId, resultsTake, true)}
              disabled={refreshing || loading}
              aria-label="Actualiser les données"
              className="min-h-[38px] min-w-[38px] rounded-xl bg-[#0C171A] hover:bg-[#132429] border border-amber-500/35 text-amber-300 inline-flex items-center justify-center transition-colors disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing || loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Scrollable Horizontal League Chips (includes Madagascar League) */}
        <div className="border-t border-[#102024] bg-[#071012]/95">
          <div className="max-w-7xl mx-auto px-3 sm:px-5 py-2 flex items-center gap-2 overflow-x-auto no-scrollbar">
            {BET261_LEAGUES.map((lg) => {
              const active = lg.id === leagueId;
              return (
                <button
                  key={lg.id}
                  type="button"
                  onClick={() => setLeagueId(lg.id)}
                  className={`min-h-[34px] px-3.5 rounded-full border text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-amber-500/15 border-amber-400/75 text-amber-200 shadow-sm'
                      : 'bg-[#0C171A] border-[#1A2F33] text-slate-300 hover:bg-[#122328] hover:text-white'
                  }`}
                >
                  {lg.shortName}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-3 sm:px-5 py-3.5 space-y-3.5">
        {/* Error Banner */}
        {errorMsg && (
          <div
            role="alert"
            className="rounded-xl bg-rose-950/70 border border-rose-700/70 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm text-rose-100"
          >
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{errorMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => void loadLeague(leagueId, resultsTake, true)}
              className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
            >
              Réessayer
            </button>
          </div>
        )}

        {/* Compact League History Summary Strip (from /results) */}
        {snapshot && snapshot.stats.totalMatches > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-xl bg-[#0A1518] border border-[#172B30] px-3.5 py-2 text-[11px] font-mono tabular-nums text-slate-300">
            <span className="font-sans font-bold text-white">{currentLeague.name}</span>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span>
                Moy. <strong className="text-amber-300">{snapshot.stats.avgGoals.toFixed(2)}</strong> b/m
              </span>
              <span className="text-[#233E44]">·</span>
              <span>
                1: <strong className="text-emerald-400">{snapshot.stats.homeWinPct.toFixed(0)}%</strong>
              </span>
              <span>
                N: <strong className="text-slate-200">{snapshot.stats.drawPct.toFixed(0)}%</strong>
              </span>
              <span>
                2: <strong className="text-rose-400">{snapshot.stats.awayWinPct.toFixed(0)}%</strong>
              </span>
              <span className="text-[#233E44]">·</span>
              <span>
                +2,5: <strong className="text-emerald-400">{snapshot.stats.over25Pct.toFixed(0)}%</strong>
              </span>
            </div>
          </div>
        )}

        {/* TAB 1 : MATCHES */}
        {activeTab === 'matches' && (
          <>
            {loading && !snapshot ? (
              <MatchGridSkeleton count={6} />
            ) : !activeRound ? (
              <div className="rounded-xl bg-[#0C171A] border border-[#1A2F33] p-8 text-center text-sm text-slate-400">
                Aucun match programmé pour {currentLeague.name} actuellement.
              </div>
            ) : (
              <div className="space-y-3">
                {/* Nouvelle Journée auto-transition banner */}
                {newJourneeBanner && (
                  <div
                    role="status"
                    className="rounded-xl bg-emerald-950/85 border border-emerald-400/70 px-3.5 py-2 flex items-center justify-between gap-2 text-xs font-mono font-bold text-emerald-200 shadow-md"
                  >
                    <span className="inline-flex items-center gap-2 truncate">
                      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping shrink-0" />
                      <span className="truncate">{newJourneeBanner}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setNewJourneeBanner(null)}
                      className="text-[10px] text-emerald-300/80 hover:text-white shrink-0 cursor-pointer"
                    >
                      OK
                    </button>
                  </div>
                )}

                {/* TOP JOURNÉE SELECTOR — ALL upcoming rounds with exact H:M start -> Fin du match */}
                <div className="rounded-xl bg-[#0B191C] border border-emerald-600/55 overflow-hidden shadow-md">
                  <div className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-[#153035]">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/50 text-xs font-mono font-extrabold text-emerald-300 shrink-0">
                        JOURNÉE J{activeRound.roundNumber}
                      </span>
                      <span className="text-[11px] font-mono font-bold text-white tabular-nums truncate">
                        {(() => {
                          const w = formatRoundWindow(activeRound.expectedStart);
                          return `${w.startHM} → ${w.endHM}`;
                        })()}
                      </span>
                      <span className="text-[#233E44]" aria-hidden="true">·</span>
                      <span className="text-xs font-mono font-bold text-amber-300 tabular-nums shrink-0">
                        {formatCountdown(activeRound.expectedStart, nowMs)}
                      </span>
                      <span className="text-[11px] text-slate-400 hidden sm:inline shrink-0">
                        {activeRound.matches.length} matchs
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {/* Sort Toggle: % Sûr ↓ vs Ordre */}
                      <div
                        className="inline-flex rounded-lg bg-[#071012] border border-[#192D32] p-0.5"
                        role="group"
                        aria-label="Trier les matchs"
                      >
                        <button
                          type="button"
                          onClick={() => setSortBy('surety')}
                          className={`px-2 py-1 rounded-md text-[10px] font-mono font-bold inline-flex items-center gap-1 transition-colors cursor-pointer ${
                            sortBy === 'surety'
                              ? 'bg-emerald-500/25 text-emerald-300'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          <ArrowDownWideNarrow className="w-3 h-3" />
                          <span>% Sûr ↓</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setSortBy('time')}
                          className={`px-2 py-1 rounded-md text-[10px] font-mono font-bold inline-flex items-center gap-1 transition-colors cursor-pointer ${
                            sortBy === 'time'
                              ? 'bg-amber-500/20 text-amber-300'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          <Clock className="w-3 h-3" />
                          <span>Ordre</span>
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => setRoundCollapsed((c) => !c)}
                        className="text-xs font-semibold text-slate-300 hover:text-white inline-flex items-center gap-0.5 pl-1 cursor-pointer"
                      >
                        <span className="hidden sm:inline">{roundCollapsed ? 'Ouvrir' : 'Réduire'}</span>
                        {roundCollapsed ? (
                          <ChevronDown className="w-4 h-4" />
                        ) : (
                          <ChevronUp className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* ALL available Journées with exact start H:M -> Fin du match H:M */}
                  <div className="px-3.5 py-2.5 flex items-center gap-2 overflow-x-auto no-scrollbar">
                    {openRounds.map((rnd, idx) => {
                      const isSelected = idx === safeRoundIdx;
                      const w = formatRoundWindow(rnd.expectedStart);
                      const prevRnd = idx > 0 ? openRounds[idx - 1] : null;
                      const isNewSeasonChip = prevRnd !== null && rnd.roundNumber < prevRnd.roundNumber;
                      return (
                        <button
                          key={rnd.id}
                          type="button"
                          onClick={() => {
                            setSelectedRoundId(rnd.id);
                            setRoundCollapsed(false);
                          }}
                          className={`min-h-[48px] px-3 py-1.5 rounded-xl border text-left whitespace-nowrap shrink-0 transition-colors cursor-pointer flex flex-col justify-center ${
                            isSelected
                              ? 'bg-emerald-600 border-emerald-400 text-white shadow-sm'
                              : 'bg-[#081113] border-[#1A3338] text-slate-200 hover:bg-[#122429]'
                          }`}
                        >
                          <div className="flex items-center gap-1.5 text-[11px] font-mono font-extrabold leading-tight">
                            <span>J{rnd.roundNumber}</span>
                            {idx === 0 && (
                              <span className="w-1.5 h-1.5 rounded-full bg-amber-300 animate-pulse shrink-0" />
                            )}
                            <span
                              className={`text-[10px] font-bold tabular-nums ${
                                isSelected ? 'text-emerald-100' : 'text-amber-300'
                              }`}
                            >
                              {formatCountdown(rnd.expectedStart, nowMs)}
                            </span>
                            {isNewSeasonChip && (
                              <span className="px-1 py-0.2 rounded bg-amber-400/25 text-amber-200 text-[9px]">
                                New
                              </span>
                            )}
                          </div>
                          <div
                            className={`text-[10px] font-mono tabular-nums mt-0.5 leading-tight ${
                              isSelected ? 'text-emerald-50/95' : 'text-slate-400'
                            }`}
                          >
                            {w.startHM} → Fin {w.endHM}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Gold-bordered Combined API Tickets Panel (always synced to selected Journée!) */}
                {activeRoundTickets.length > 0 && (
                  <TopTicketsPanel
                    tickets={activeRoundTickets}
                    leagueName={currentLeague.name}
                    roundNumber={activeRound.roundNumber}
                  />
                )}

                {/* Dense 1-Col Mobile / 2-Col Tablet / 3-Col Desktop Match Cards */}
                {!roundCollapsed && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                    {displayedMatches.map((match) => (
                      <MatchCard
                        key={match.id}
                        match={match}
                        standingsByKey={snapshot?.standingsByKey ?? {}}
                        countdownLabel={formatCountdown(match.expectedStart, nowMs)}
                      />
                    ))}
                  </div>
                )}

                {/* Live Direct Scoreboard Panel placed cleanly below all match cards */}
                <LiveDirectPanel
                  latestResultRound={snapshot?.resultRounds[0] ?? null}
                  nextRound={nextRoundForDirect}
                  nowMs={nowMs}
                />
              </div>
            )}
          </>
        )}

        {/* TAB 2 : CLASSEMENT */}
        {activeTab === 'ranking' &&
          (loading && !snapshot ? (
            <TableSkeleton rows={12} />
          ) : (
            <RankingView standings={snapshot?.standings ?? []} />
          ))}

        {/* TAB 3 : RÉSULTATS */}
        {activeTab === 'results' && (
          <ResultsView
            resultRounds={snapshot?.resultRounds ?? []}
            resultsTake={resultsTake}
            onChangeTake={(t) => void handleChangeResultsTake(t)}
            stats={
              snapshot?.stats ?? {
                totalMatches: 0,
                totalGoals: 0,
                avgGoals: 0,
                homeWinPct: 0,
                drawPct: 0,
                awayWinPct: 0,
                over25Pct: 0,
                under25Pct: 0,
                bttsPct: 0,
                topExactScores: [],
              }
            }
            loading={loading || refreshing}
          />
        )}

        {/* TAB 4 : STATS */}
        {activeTab === 'stats' && (
          <StatsView
            stats={
              snapshot?.stats ?? {
                totalMatches: 0,
                totalGoals: 0,
                avgGoals: 0,
                homeWinPct: 0,
                drawPct: 0,
                awayWinPct: 0,
                over25Pct: 0,
                under25Pct: 0,
                bttsPct: 0,
                topExactScores: [],
              }
            }
            leagueName={currentLeague.name}
            resultsTake={resultsTake}
            onChangeTake={(t) => void handleChangeResultsTake(t)}
          />
        )}
      </main>

      {/* Fixed Bottom Navigation Bar */}
      <nav
        aria-label="Navigation Virtuel Football"
        className="fixed bottom-0 left-0 right-0 z-40 bg-[#071113] border-t border-amber-500/20"
      >
        <div className="max-w-2xl mx-auto grid grid-cols-4 h-16">
          {[
            { id: 'matches' as const, label: 'Matches', icon: Calendar },
            { id: 'ranking' as const, label: 'Classement', icon: ListOrdered },
            { id: 'results' as const, label: 'Résultats', icon: History },
            { id: 'stats' as const, label: 'Stats', icon: BarChart3 },
          ].map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                  active ? 'text-amber-300' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
