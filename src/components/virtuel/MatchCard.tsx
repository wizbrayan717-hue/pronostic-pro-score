import { ChevronDown, ChevronUp, Flame, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { normalizeTeamKey } from '../../services/bet261Api';
import { LiveMatch, TeamStanding } from '../../types/bet261';
import { FormDots } from './FormDots';

interface MatchCardProps {
  match: LiveMatch;
  standingsByKey: Record<string, TeamStanding>;
  countdownLabel: string;
}

function fmtOdd(val: number | null | undefined): string {
  if (typeof val !== 'number' || !Number.isFinite(val)) return '—';
  return val.toFixed(2).replace('.', ',');
}

function SuretyBadge({ prob }: { prob: number }) {
  if (prob >= 76) {
    return (
      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/50 text-[9px] font-mono font-extrabold text-emerald-300 shrink-0">
        SÛR <Flame className="w-2.5 h-2.5 text-amber-400 fill-amber-400" />
      </span>
    );
  }
  if (prob >= 62) {
    return (
      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-400/45 text-[9px] font-mono font-extrabold text-amber-300 shrink-0">
        FIABLE
      </span>
    );
  }
  return null;
}

export function MatchCard({ match, standingsByKey, countdownLabel }: MatchCardProps) {
  const [expanded, setExpanded] = useState(false);

  const homeRank = standingsByKey[normalizeTeamKey(match.homeTeam)];
  const awayRank = standingsByKey[normalizeTeamKey(match.awayTeam)];

  const extraMarketsCount = Math.max(
    0,
    match.markets.filter((m) => m.betTypeId !== 30083 && m.name !== '1X2').length
  );

  const sig = match.signals;
  const isRisky = sig.isRiskyUpset;
  const isTopSure = sig.suretyScore >= 68;

  return (
    <article
      className={`rounded-xl bg-[#0C171A] border transition-colors overflow-hidden flex flex-col ${
        isRisky
          ? 'border-rose-700/75'
          : isTopSure
            ? 'border-emerald-500/65'
            : 'border-[#1A2F33]'
      }`}
    >
      {/* Top Match Header: #Pos Home vs Away #Pos + Indice de Sûreté */}
      <div className="px-3 pt-2.5 pb-2 space-y-1.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center gap-1.5 min-w-0">
              {homeRank && (
                <span className="text-[10px] font-mono font-bold text-slate-400 shrink-0 tabular-nums">
                  #{homeRank.position}
                </span>
              )}
              <span className="text-[13px] font-bold text-white truncate">{match.homeTeam}</span>
              {homeRank && homeRank.history.length > 0 && (
                <FormDots form={homeRank.history} size="xs" />
              )}
            </div>
            <div className="flex items-center gap-1.5 min-w-0">
              {awayRank && (
                <span className="text-[10px] font-mono font-bold text-slate-400 shrink-0 tabular-nums">
                  #{awayRank.position}
                </span>
              )}
              <span className="text-[13px] font-bold text-white truncate">{match.awayTeam}</span>
              {awayRank && awayRank.history.length > 0 && (
                <FormDots form={awayRank.history} size="xs" />
              )}
            </div>
          </div>

          <div className="text-right shrink-0 space-y-0.5">
            <div
              className={`text-[11px] font-mono font-extrabold tabular-nums inline-flex items-center gap-1 ${
                isTopSure
                  ? 'text-emerald-400'
                  : isRisky
                    ? 'text-rose-400'
                    : 'text-amber-300'
              }`}
            >
              <ShieldCheck className="w-3 h-3 shrink-0" />
              <span>{Math.round(sig.suretyScore)}%</span>
            </div>
            <div className="text-[10px] font-mono text-slate-400 tabular-nums">
              J{match.roundNumber} · {countdownLabel}
            </div>
          </div>
        </div>
      </div>

      {/* 1 / X / 2 Odds Row (ONLY active === true && bettingAllowed === true) */}
      <div className="px-3 pb-2">
        <div className="grid grid-cols-3 gap-1.5">
          {[
            { label: '1', item: match.odds1X2.home },
            { label: 'X', item: match.odds1X2.draw },
            { label: '2', item: match.odds1X2.away },
          ].map(({ label, item }) => {
            const isFav =
              item &&
              sig.favoriteLabel === label &&
              (label === 'X' || item.normalizedProb >= 50);
            return (
              <div
                key={label}
                className={`rounded-lg px-2 py-1 text-center border ${
                  isFav
                    ? 'bg-emerald-500/12 border-emerald-500/50'
                    : 'bg-[#081113] border-[#192C30]'
                }`}
              >
                <div className="flex items-center justify-between text-[10px] leading-none">
                  <span className="font-semibold text-slate-400">{label}</span>
                  <span
                    className={`font-mono font-bold tabular-nums ${
                      isFav ? 'text-emerald-400' : 'text-amber-300'
                    }`}
                  >
                    {item ? fmtOdd(item.odds) : '—'}
                  </span>
                </div>
                <div className="mt-1 text-[10px] font-mono text-slate-400 tabular-nums leading-none">
                  {item ? `${item.impliedProb.toFixed(1)}%` : '—'}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Stacked Signal Block matching Screenshot #1 (ordered high-certainty first!) */}
      <div className="px-3 pb-2.5">
        <div
          className={`rounded-lg border p-2 space-y-1 text-[11px] font-mono tabular-nums ${
            isRisky
              ? 'bg-[#170C10] border-rose-800/60'
              : 'bg-[#071014] border-[#16282D]'
          }`}
        >
          {/* Line 1: Main Best Market (DC adv. if small odd < 50%, or 1X2 >= 50%) */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-slate-400">{sig.mainCategory}</span>
              <span className="font-extrabold text-amber-300">{sig.mainLabel}</span>
              <span className="font-bold text-white">{sig.mainProb.toFixed(0)}%</span>
              {sig.victoryBlocked && (
                <span className="text-[9px] font-sans font-semibold text-sky-300 truncate">
                  (Adv. · {sig.favoriteLabel} &lt;50%)
                </span>
              )}
            </div>
            <SuretyBadge prob={sig.mainProb} />
          </div>

          {/* Line 2: Over/Under 2.5 */}
          {sig.ouProb !== null && (
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-emerald-400 font-bold">{sig.ouLabel}</span>
                <span className="text-white font-bold">{sig.ouProb.toFixed(0)}%</span>
              </div>
              <SuretyBadge prob={sig.ouProb} />
            </div>
          )}

          {/* Line 3: G/NG (BTTS) — Explicit 2 choices: OUI (>50%) vs NON (<50% Oui), verified with API odds */}
          {sig.bttsProb !== null && (() => {
            const yesPct = typeof sig.bttsYesProb === 'number' ? sig.bttsYesProb : sig.bttsLabel.includes('Oui') ? sig.bttsProb : 100 - sig.bttsProb;
            const noPct = typeof sig.bttsNoProb === 'number' ? sig.bttsNoProb : 100 - yesPct;
            const yesLeads = yesPct >= 50;
            return (
              <div className="pt-1 space-y-1">
                <div className="flex items-center justify-between gap-2 text-[9px]">
                  <span className="text-slate-400 uppercase tracking-wide font-semibold">
                    G/NG · API & Résultats
                  </span>
                  {sig.bttsReliability === 'FIABLE' ? (
                    <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-400/45 font-mono font-extrabold text-amber-300 shrink-0">
                      FIABLE
                    </span>
                  ) : sig.bttsReliability === 'PRUDENT' ? (
                    <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-sky-500/10 border border-sky-400/35 font-mono font-bold text-sky-300 shrink-0">
                      PRUDENT
                    </span>
                  ) : (
                    <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-slate-500/15 border border-slate-500/40 font-mono font-bold text-slate-300 shrink-0">
                      50/50 · RISQUÉ
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                  <div
                    className={`rounded-md px-2 py-1 border flex items-center justify-between gap-1 ${
                      yesLeads
                        ? 'bg-emerald-500/15 border-emerald-400/60 text-emerald-200'
                        : 'bg-[#091215] border-[#1A2F33] text-slate-400'
                    }`}
                  >
                    <span className="font-bold">OUI</span>
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <strong className={yesLeads ? 'text-white' : 'text-slate-300'}>
                        {yesPct.toFixed(0)}%
                      </strong>
                      {sig.bttsYesOdds != null && (
                        <span className={yesLeads ? 'text-amber-300 font-bold' : 'text-slate-500'}>
                          @{fmtOdd(sig.bttsYesOdds)}
                        </span>
                      )}
                    </span>
                  </div>
                  <div
                    className={`rounded-md px-2 py-1 border flex items-center justify-between gap-1 ${
                      !yesLeads
                        ? 'bg-sky-500/15 border-sky-400/60 text-sky-200'
                        : 'bg-[#091215] border-[#1A2F33] text-slate-400'
                    }`}
                  >
                    <span className="font-bold">NON</span>
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <strong className={!yesLeads ? 'text-white' : 'text-slate-300'}>
                        {noPct.toFixed(0)}%
                      </strong>
                      {sig.bttsNoOdds != null && (
                        <span className={!yesLeads ? 'text-amber-300 font-bold' : 'text-slate-500'}>
                          @{fmtOdd(sig.bttsNoOdds)}
                        </span>
                      )}
                    </span>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Line 4: Total de Buts — Compact single-row T1..T6 strip driven by real BET261 API */}
          {sig.totalGoalsBreakdown && sig.totalGoalsBreakdown.length > 0 ? (
            <div className="pt-1 border-t border-[#142529] space-y-1">
              <div
                className="flex items-center justify-between gap-2 text-[9px] leading-none"
                title="% = Indice API dynamique · dessous = @cote"
              >
                <span className="text-slate-400 uppercase tracking-wide font-semibold">
                  Total Buts (1–6)
                </span>
                <div className="flex items-center gap-1.5">
                  {sig.totalGoalsSafeRange && (
                    <span className="text-[8.5px] text-slate-400 tabular-nums">
                      Sûr: <strong className="text-emerald-300">{sig.totalGoalsSafeRange.label.replace(' buts', '')}b</strong> ({sig.totalGoalsSafeRange.prob}%)
                    </span>
                  )}
                  {sig.totalGoalsTightGap ? (
                    <span className="px-1 py-0.5 rounded bg-amber-500/15 border border-amber-400/45 text-[8px] font-mono font-bold text-amber-300 shrink-0">
                      Serré
                    </span>
                  ) : (
                    <span className="px-1 py-0.5 rounded bg-emerald-500/15 border border-emerald-400/50 text-[8px] font-mono font-extrabold text-emerald-300 shrink-0">
                      #1 T{sig.totalGoalsBreakdown.find((x) => x.isTop)?.goals ?? '—'}
                    </span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-6 gap-0.5 text-center">
                {sig.totalGoalsBreakdown.map((opt) => (
                  <div
                    key={opt.goals}
                    title={`Total ${opt.goals} · Indice API ${opt.indexPct}% · Réel ${opt.rawProb}%${opt.odds != null ? ` · @${fmtOdd(opt.odds)}` : ''}`}
                    className={`rounded px-0.5 py-0.5 border leading-tight ${
                      opt.isTop
                        ? 'bg-emerald-500/18 border-emerald-400/75 text-white'
                        : opt.isRunnerUp
                          ? 'bg-amber-500/10 border-amber-400/40 text-slate-200'
                          : 'bg-[#081113] border-[#182B30] text-slate-400'
                    }`}
                  >
                    <div
                      className={`text-[8px] font-extrabold leading-none ${
                        opt.isTop
                          ? 'text-emerald-300'
                          : opt.isRunnerUp
                            ? 'text-amber-300'
                            : 'text-slate-400'
                      }`}
                    >
                      T{opt.goals}
                    </div>
                    <div
                      className={`text-[9.5px] font-mono font-extrabold tabular-nums mt-0.5 leading-none ${
                        opt.isTop
                          ? 'text-emerald-300'
                          : opt.isRunnerUp
                            ? 'text-white'
                            : 'text-slate-300'
                      }`}
                    >
                      {opt.indexPct}%
                    </div>
                    <div
                      className={`text-[7.5px] font-mono tabular-nums mt-0.5 leading-none ${
                        opt.isTop ? 'text-amber-300 font-bold' : 'text-slate-500'
                      }`}
                    >
                      {opt.odds != null ? `@${opt.odds.toFixed(1).replace('.', ',')}` : `${Math.round(opt.rawProb)}%`}
                    </div>
                  </div>
                ))}
              </div>
              {typeof sig.totalGoalsZeroProb === 'number' && sig.totalGoalsZeroProb >= 10 && (
                <div className="text-[8px] text-sky-300 tabular-nums leading-none text-right">
                  0 but: {Math.round(sig.totalGoalsZeroProb)}% réel
                </div>
              )}
            </div>
          ) : sig.topTotalGoals.length > 0 ? (
            <div className="flex items-center justify-between gap-2 text-[10px] pt-0.5">
              <div className="flex items-center gap-2 min-w-0 flex-wrap">
                <span className="text-slate-400">BUT</span>
                {sig.topTotalGoals.map((tg, i) => (
                  <span key={tg.goals} className={i === 0 ? 'text-white font-bold whitespace-nowrap' : 'text-slate-400 whitespace-nowrap'}>
                    {tg.goals}{' '}
                    <span className={i === 0 ? 'text-emerald-300 font-extrabold' : 'text-slate-300'}>
                      {tg.prob.toFixed(0)}%
                    </span>
                    {tg.odds != null && (
                      <span className={i === 0 ? 'text-amber-300 font-bold ml-0.5' : 'text-slate-500 ml-0.5'}>
                        @{fmtOdd(tg.odds)}
                      </span>
                    )}
                    {i === 0 && sig.topTotalGoals.length > 1 ? ' /' : ''}
                  </span>
                ))}
              </div>
              <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-400/45 text-[9px] font-mono font-extrabold text-emerald-300 shrink-0">
                #1 API
              </span>
            </div>
          ) : null}

          {/* Line 5: Score Exact — Strictly ranked by API posterior, displaying dynamic Indice API % + real @cote */}
          {sig.topScores.length > 0 && (
            <div className="pt-1.5 border-t border-[#142529] space-y-1">
              <div className="flex items-center justify-between text-[10px]">
                <span className="text-slate-400 uppercase tracking-wide">
                  Score Exact · Indice API ({sig.marketsCount})
                </span>
                {sig.beatTrapOdd && sig.rawMinOddScore && (
                  <span className="text-amber-300 font-semibold">
                    Ajusté (vs {sig.rawMinOddScore})
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px]">
                {sig.topScores.map((sc, i) => {
                  const displayIdx = typeof sc.indexPct === 'number' ? sc.indexPct : Math.round(sc.prob);
                  return (
                    <span key={sc.score} className="inline-flex items-center gap-1 whitespace-nowrap">
                      <strong className={i === 0 ? 'text-emerald-300 text-xs' : 'text-slate-300'}>
                        {sc.score}
                      </strong>
                      <span className={i === 0 ? 'text-emerald-300 font-extrabold' : 'text-slate-400 font-semibold'}>
                        {displayIdx}%
                      </span>
                      {i === 0 && sc.odds != null && (
                        <span className="text-[9px] text-amber-300 font-bold">
                          @{fmtOdd(sc.odds)}
                        </span>
                      )}
                      {i === 0 && (
                        <span className="text-[8px] text-slate-500">
                          (réel {sc.prob.toFixed(1).replace('.0', '')}%)
                        </span>
                      )}
                      {i === 0 && sc.isStrong && (
                        <Flame className="w-2.5 h-2.5 text-amber-400 fill-amber-400" />
                      )}
                    </span>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Expand Button: + de marchés */}
      {match.markets.length > 0 && (
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="mt-auto w-full min-h-[38px] px-3 py-2 border-t border-[#16282D] bg-[#0A1417] hover:bg-[#112227] text-xs font-semibold text-emerald-400 flex items-center justify-between gap-2 transition-colors cursor-pointer"
        >
          <span>
            {expanded
              ? 'Masquer les marchés'
              : `+ de marchés (${extraMarketsCount || match.markets.length})`}
          </span>
          {expanded ? <ChevronUp className="w-4 h-4 shrink-0" /> : <ChevronDown className="w-4 h-4 shrink-0" />}
        </button>
      )}

      {/* Expanded All Active Markets */}
      {expanded && (
        <div className="border-t border-[#16282D] bg-[#070F11] p-3 space-y-3 max-h-[380px] overflow-y-auto">
          {match.markets.map((mkt, idx) => (
            <div key={`${mkt.betTypeId}-${idx}`} className="space-y-1.5">
              <div className="text-[11px] font-bold text-slate-300 flex items-center justify-between">
                <span className="truncate">{mkt.name}</span>
                <span className="text-[10px] font-mono text-slate-500">
                  {mkt.items.length} choix
                </span>
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
                {mkt.items.map((it) => (
                  <div
                    key={it.id}
                    className="rounded-md bg-[#0C171A] border border-[#192C30] px-2 py-1 text-center"
                  >
                    <div className="text-[10px] text-slate-400 truncate" title={it.shortName}>
                      {it.shortName}
                    </div>
                    <div className="text-[11px] font-mono font-bold text-amber-300 tabular-nums">
                      {fmtOdd(it.odds)}
                    </div>
                    <div className="text-[9px] font-mono text-slate-500 tabular-nums">
                      {(it.impliedProb * 100).toFixed(1)}%
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </article>
  );
}
