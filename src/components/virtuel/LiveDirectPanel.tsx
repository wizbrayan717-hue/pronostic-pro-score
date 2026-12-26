import { LiveRound, ResultRound } from '../../types/bet261';

interface LiveDirectPanelProps {
  latestResultRound: ResultRound | null;
  nextRound?: LiveRound | null;
  nowMs: number;
}

/**
 * Sporty-Tech InstantLeagues publishes round J_n into /results around expectedStart + 60s,
 * and replaces it with J_{n+1} around expectedStart + 180s (a 120-second cycle).
 */
export const ROUND_PUBLISH_OFFSET_MS = 60_000;
export const LIVE_ADVANCE_SEC = 14;
export const LIVE_PLAYBACK_SEC = 68;
export const ROUND_WINDOW_SEC = 120;

export function getLiveClockState(expectedStartIso: string, nowMs: number) {
  const startMs = new Date(expectedStartIso).getTime();
  if (Number.isNaN(startMs)) {
    return {
      elapsedInWindowSec: LIVE_PLAYBACK_SEC,
      liveMinute: 90,
      phase: 'ended' as const,
      progressPct: 100,
      needsNextRoundPoll: true,
      countdownToNextSec: 0,
    };
  }

  const rawElapsedSec = (nowMs - (startMs + ROUND_PUBLISH_OFFSET_MS)) / 1000;
  // Intentionally run slightly ahead (+LIVE_ADVANCE_SEC) over a brisk 68s window so it NEVER lags behind BET261
  const advancedElapsedSec = Math.max(0, rawElapsedSec + LIVE_ADVANCE_SEC);
  const elapsedInWindowSec = advancedElapsedSec;
  const liveMinute = Math.min(90, Math.floor((elapsedInWindowSec / LIVE_PLAYBACK_SEC) * 90));
  const progressPct = Math.min(100, (elapsedInWindowSec / LIVE_PLAYBACK_SEC) * 100);
  const countdownToNextSec = Math.max(0, Math.ceil(ROUND_WINDOW_SEC - rawElapsedSec));

  let phase: 'live' | 'halftime' | 'ended' | 'waiting_next' = 'live';
  if (rawElapsedSec >= ROUND_WINDOW_SEC - 2) {
    phase = 'waiting_next';
  } else if (advancedElapsedSec >= LIVE_PLAYBACK_SEC) {
    phase = 'ended';
  } else if (liveMinute === 45) {
    phase = 'halftime';
  }

  return {
    elapsedInWindowSec,
    liveMinute,
    phase,
    progressPct,
    countdownToNextSec,
    // Pre-arm rapid polling 10 seconds BEFORE kickoff so 0' catches BET261 immediately
    needsNextRoundPoll: rawElapsedSec >= ROUND_WINDOW_SEC - 10,
  };
}

function fmtSecMMSS(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export function LiveDirectPanel({
  latestResultRound,
  nextRound,
  nowMs,
}: LiveDirectPanelProps) {
  if (!latestResultRound || latestResultRound.matches.length === 0) {
    return null;
  }

  const { liveMinute, phase, progressPct, countdownToNextSec } = getLiveClockState(
    latestResultRound.expectedStart,
    nowMs
  );

  // Compare timestamps (NOT roundNumber) so season rollovers J38 -> J1 work seamlessly!
  const latestResStartMs = new Date(latestResultRound.expectedStart).getTime();
  const nextRoundStartMs = nextRound ? new Date(nextRound.expectedStart).getTime() : NaN;
  const isNextRoundStrictlyNewer =
    Boolean(nextRound && nextRound.matches.length > 0) &&
    ((Number.isFinite(latestResStartMs) &&
      Number.isFinite(nextRoundStartMs) &&
      nextRoundStartMs > latestResStartMs) ||
      (nextRound!.roundNumber !== latestResultRound.roundNumber &&
        !Number.isFinite(latestResStartMs)));

  // Check if next round is already ready to enter DIRECT at 0'
  const showIncomingZero = phase === 'waiting_next' && isNextRoundStrictlyNewer;

  if (showIncomingZero && nextRound) {
    return (
      <section className="rounded-xl bg-[#071514] border border-amber-400/75 overflow-hidden shadow-lg">
        <div className="px-3.5 py-2 flex items-center justify-between gap-2 border-b border-amber-900/50">
          <div className="flex items-center gap-2 text-xs font-mono font-bold min-w-0">
            <span
              className="w-3 h-3 rounded-full bg-black border-2 border-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.9)] animate-ping shrink-0"
              aria-hidden="true"
            />
            <span className="text-amber-300 tracking-wide truncate">
              DIRECT · J{nextRound.roundNumber} · 0&apos;
            </span>
          </div>
          <span className="text-[11px] font-mono text-amber-200/90 shrink-0 tabular-nums">
            {countdownToNextSec > 0 ? `Prêt · ${fmtSecMMSS(countdownToNextSec)}` : 'Coup d’envoi...'}
          </span>
        </div>
        <div className="h-1 bg-[#1C1A0B] w-full overflow-hidden">
          <div className="h-full w-2 bg-amber-400 animate-pulse" />
        </div>
        <div className="p-2.5 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
          {nextRound.matches.map((m) => (
            <div
              key={`incoming-${m.id}`}
              className="rounded-lg px-2.5 py-1.5 border bg-[#081214] border-amber-500/35 flex items-center justify-between gap-2 text-[11px] sm:text-xs"
            >
              <span className="truncate flex-1 text-slate-200">{m.homeTeam}</span>
              <span className="px-2 py-0.5 rounded font-mono font-extrabold tabular-nums bg-amber-500/15 text-amber-300 shrink-0">
                0-0
              </span>
              <span className="truncate flex-1 text-right text-slate-200">{m.awayTeam}</span>
            </div>
          ))}
        </div>
      </section>
    );
  }

  const isFinished = phase === 'ended' || phase === 'waiting_next';

  const statusText =
    phase === 'waiting_next'
      ? nextRound
        ? `DIRECT · J${nextRound.roundNumber} · 0'`
        : 'MAJ DIRECT...'
      : phase === 'ended'
        ? `TERMINÉ · J${latestResultRound.roundNumber} · 90'`
        : phase === 'halftime'
          ? `MI-TPS · J${latestResultRound.roundNumber} · 45'`
          : `DIRECT · J${latestResultRound.roundNumber} · ${liveMinute}'`;

  const dotClass =
    phase === 'waiting_next'
      ? 'bg-black border-2 border-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.9)] animate-ping'
      : phase === 'ended'
        ? 'bg-black border-2 border-emerald-500'
        : phase === 'halftime'
          ? 'bg-black border-2 border-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.8)] animate-pulse'
          : 'bg-black border-2 border-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.95)] animate-pulse';

  return (
    <section className="rounded-xl bg-[#071514] border border-emerald-500/60 overflow-hidden shadow-lg">
      {/* Header matching Screenshot #2: pulsing black dot + DIRECT · JXX · mm' (AVANCE) + ready next round timer */}
      <div className="px-3.5 py-2 flex items-center justify-between gap-2 border-b border-emerald-900/60">
        <div className="flex items-center gap-2 text-xs font-mono font-bold min-w-0">
          <span className={`w-3 h-3 rounded-full shrink-0 ${dotClass}`} aria-hidden="true" />
          <span className="text-emerald-400 tracking-wide truncate">{statusText}</span>
          {!isFinished && (
            <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-400/40 text-[9px] text-emerald-200 font-bold shrink-0">
              AVANCE
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 text-[10px] sm:text-[11px] font-mono shrink-0 tabular-nums">
          {isNextRoundStrictlyNewer && nextRound && (
            <span className="px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-400/40 text-amber-300 font-bold">
              J{nextRound.roundNumber} prêt · {fmtSecMMSS(countdownToNextSec)}
            </span>
          )}
          <span className="text-emerald-300/80 hidden sm:inline">
            {isFinished ? 'Score final' : `${latestResultRound.matches.length} matchs`}
          </span>
        </div>
      </div>

      {/* Live minute progress bar */}
      <div className="h-1 bg-[#0C211E] w-full overflow-hidden">
        <div
          className={`h-full transition-[width] duration-500 ease-linear ${
            phase === 'waiting_next'
              ? 'bg-amber-400'
              : phase === 'ended'
                ? 'bg-emerald-500'
                : 'bg-gradient-to-r from-emerald-500 via-teal-400 to-amber-300'
          }`}
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* Compact 2-column live score grid */}
      <div className="p-2.5 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
        {latestResultRound.matches.map((m) => {
          const visibleGoals = isFinished
            ? m.goals
            : m.goals.filter((g) => g.minute <= liveMinute);

          let homeScore = 0;
          let awayScore = 0;
          if (isFinished) {
            homeScore = m.homeScore;
            awayScore = m.awayScore;
          } else if (visibleGoals.length > 0) {
            const last = visibleGoals[visibleGoals.length - 1];
            homeScore = last.homeScore;
            awayScore = last.awayScore;
          }

          const hasScored = homeScore + awayScore > 0;
          const justScored =
            !isFinished &&
            visibleGoals.some((g) => liveMinute >= g.minute && liveMinute - g.minute <= 4);

          return (
            <div
              key={m.id}
              className={`rounded-lg px-2.5 py-1.5 border flex items-center justify-between gap-2 text-[11px] sm:text-xs transition-colors ${
                justScored
                  ? 'bg-emerald-950/70 border-emerald-400'
                  : hasScored
                    ? 'bg-[#0A1E1B] border-emerald-700/60'
                    : 'bg-[#081214] border-[#172B30]'
              }`}
            >
              <span
                className={`truncate flex-1 ${
                  homeScore > awayScore ? 'font-bold text-white' : 'text-slate-300'
                }`}
              >
                {m.homeTeam}
              </span>
              <div className="flex flex-col items-center shrink-0">
                <span
                  className={`px-2 py-0.5 rounded font-mono font-extrabold tabular-nums ${
                    justScored
                      ? 'bg-amber-400/25 text-amber-200 ring-1 ring-amber-400/60'
                      : hasScored
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-[#102024] text-slate-300'
                  }`}
                >
                  {homeScore}-{awayScore}
                </span>
                {visibleGoals.length > 0 && (
                  <span className="text-[9px] font-mono text-emerald-400/80 leading-tight mt-0.5">
                    {visibleGoals[visibleGoals.length - 1].minute}&apos;
                    {justScored ? ' BUT!' : ''}
                  </span>
                )}
              </div>
              <span
                className={`truncate flex-1 text-right ${
                  awayScore > homeScore ? 'font-bold text-white' : 'text-slate-300'
                }`}
              >
                {m.awayTeam}
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
