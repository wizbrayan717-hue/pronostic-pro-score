import { LeagueHistoryStats, ResultRound } from '../../types/bet261';

interface ResultsViewProps {
  resultRounds: ResultRound[];
  resultsTake: 4 | 10 | 20;
  onChangeTake: (take: 4 | 10 | 20) => void;
  stats: LeagueHistoryStats;
  loading: boolean;
}

function formatTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}

export function ResultsView({
  resultRounds,
  resultsTake,
  onChangeTake,
  stats,
  loading,
}: ResultsViewProps) {
  return (
    <div className="space-y-4">
      {/* Selector 4 / 10 / 20 + Quick Stats */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#0C171A] border border-[#1A2F33] px-3.5 py-3">
        <div className="flex items-center gap-1.5">
          <span className="text-xs font-semibold text-slate-400 mr-1">Journées :</span>
          {([4, 10, 20] as const).map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => onChangeTake(n)}
              className={`min-h-[36px] min-w-[44px] px-3 rounded-lg text-xs font-mono font-bold transition-colors cursor-pointer ${
                resultsTake === n
                  ? 'bg-emerald-600 text-white'
                  : 'bg-[#081113] border border-[#1A2F33] text-slate-300 hover:bg-[#122226]'
              }`}
            >
              {n}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono tabular-nums text-slate-300">
          <span>
            <strong className="text-white">{stats.totalMatches}</strong> matchs
          </span>
          <span className="text-[#233E44]">·</span>
          <span>
            Moy. <strong className="text-amber-300">{stats.avgGoals.toFixed(2)}</strong> buts
          </span>
          <span className="text-[#233E44]">·</span>
          <span>
            +2,5 : <strong className="text-emerald-400">{stats.over25Pct.toFixed(1)}%</strong>
          </span>
        </div>
      </div>

      {loading && resultRounds.length === 0 ? (
        <div className="rounded-xl bg-[#0C171A] border border-[#1A2F33] p-8 text-center text-sm text-slate-400">
          Chargement des résultats...
        </div>
      ) : resultRounds.length === 0 ? (
        <div className="rounded-xl bg-[#0C171A] border border-[#1A2F33] p-8 text-center text-sm text-slate-400">
          Aucun résultat récent disponible pour cette ligue.
        </div>
      ) : (
        <div className="space-y-3.5">
          {resultRounds.map((rnd) => (
            <section
              key={`res-${rnd.roundNumber}-${rnd.expectedStart}`}
              className="rounded-xl bg-[#0C171A] border border-[#1A2F33] overflow-hidden"
            >
              <div className="px-3.5 py-2 bg-[#0F1E22] border-b border-[#182B30] flex items-center justify-between text-xs">
                <span className="font-bold text-emerald-400 font-mono">
                  Journée {rnd.roundNumber}
                </span>
                <span className="font-mono text-slate-400 tabular-nums">
                  {formatTime(rnd.expectedStart)}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 divide-y divide-[#142529] sm:divide-y-0 sm:gap-px sm:bg-[#142529]">
                {rnd.matches.map((m) => {
                  const total = m.homeScore + m.awayScore;
                  const homeGoals = m.goals.filter((g) => g.team.toLowerCase() === 'home');
                  const awayGoals = m.goals.filter((g) => g.team.toLowerCase() === 'away');
                  return (
                    <div key={m.id} className="bg-[#0C171A] px-3.5 py-2.5 space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs sm:text-[13px]">
                        <span
                          className={`truncate flex-1 ${
                            m.homeScore > m.awayScore
                              ? 'font-bold text-white'
                              : 'text-slate-300'
                          }`}
                        >
                          {m.homeTeam}
                        </span>
                        <span
                          className={`font-mono font-extrabold px-2 py-0.5 rounded bg-[#081113] border tabular-nums shrink-0 ${
                            total >= 3
                              ? 'border-emerald-600/50 text-emerald-400'
                              : 'border-[#1A2F33] text-amber-300'
                          }`}
                        >
                          {m.homeScore} - {m.awayScore}
                        </span>
                        <span
                          className={`truncate flex-1 text-right ${
                            m.awayScore > m.homeScore
                              ? 'font-bold text-white'
                              : 'text-slate-300'
                          }`}
                        >
                          {m.awayTeam}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-slate-400 tabular-nums">
                        <span className="truncate flex-1">
                          {homeGoals.map((g) => `${g.minute}'`).join(' ')}
                        </span>
                        <span className="shrink-0 text-slate-500">MT {m.halfTimeScore}</span>
                        <span className="truncate flex-1 text-right">
                          {awayGoals.map((g) => `${g.minute}'`).join(' ')}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
