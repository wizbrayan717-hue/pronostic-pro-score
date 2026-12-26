import { LeagueHistoryStats } from '../../types/bet261';

export function StatsView({
  stats,
  leagueName,
  resultsTake,
  onChangeTake,
}: {
  stats: LeagueHistoryStats;
  leagueName: string;
  resultsTake: 4 | 10 | 20;
  onChangeTake: (take: 4 | 10 | 20) => void;
}) {
  return (
    <div className="space-y-4">
      {/* Scope bar */}
      <div className="rounded-xl bg-[#0C171A] border border-[#1A2F33] p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-white">Statistiques — {leagueName}</h2>
          <p className="text-xs text-slate-400 font-mono tabular-nums">
            Calculées sur {stats.totalMatches} matchs récents ({stats.totalGoals} buts inscrits)
          </p>
        </div>
        <div className="flex items-center gap-1.5">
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
              {n}J
            </button>
          ))}
        </div>
      </div>

      {/* Primary KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-xl bg-[#0C171A] border border-[#1A2F33] p-4">
          <div className="text-[11px] text-slate-400">Moyenne de buts</div>
          <div className="text-2xl font-mono font-extrabold text-amber-300 mt-1 tabular-nums">
            {stats.avgGoals.toFixed(2)}
          </div>
        </div>
        <div className="rounded-xl bg-[#0C171A] border border-[#1A2F33] p-4">
          <div className="text-[11px] text-slate-400">+2,5 buts</div>
          <div className="text-2xl font-mono font-extrabold text-emerald-400 mt-1 tabular-nums">
            {stats.over25Pct.toFixed(1)}%
          </div>
        </div>
        <div className="rounded-xl bg-[#0C171A] border border-[#1A2F33] p-4">
          <div className="text-[11px] text-slate-400">-2,5 buts</div>
          <div className="text-2xl font-mono font-extrabold text-slate-200 mt-1 tabular-nums">
            {stats.under25Pct.toFixed(1)}%
          </div>
        </div>
        <div className="rounded-xl bg-[#0C171A] border border-[#1A2F33] p-4">
          <div className="text-[11px] text-slate-400">G/NG (BTTS Oui)</div>
          <div className="text-2xl font-mono font-extrabold text-sky-300 mt-1 tabular-nums">
            {stats.bttsPct.toFixed(1)}%
          </div>
        </div>
      </div>

      {/* 1 / X / 2 Split Bar */}
      <section className="rounded-xl bg-[#0C171A] border border-[#1A2F33] p-4 space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
          Répartition Victoires Domicile / Nul / Extérieur
        </h3>

        <div className="h-4 w-full rounded-full overflow-hidden flex bg-[#081113]">
          <div
            className="bg-emerald-500 h-full"
            style={{ width: `${stats.homeWinPct}%` }}
            title={`Domicile ${stats.homeWinPct.toFixed(1)}%`}
          />
          <div
            className="bg-slate-400 h-full"
            style={{ width: `${stats.drawPct}%` }}
            title={`Nul ${stats.drawPct.toFixed(1)}%`}
          />
          <div
            className="bg-rose-500 h-full"
            style={{ width: `${stats.awayWinPct}%` }}
            title={`Extérieur ${stats.awayWinPct.toFixed(1)}%`}
          />
        </div>

        <div className="grid grid-cols-3 gap-2 text-center font-mono tabular-nums">
          <div className="rounded-lg bg-[#081113] border border-[#192C30] py-2">
            <div className="text-[10px] text-emerald-400">Domicile (1)</div>
            <div className="text-base font-bold text-white mt-0.5">
              {stats.homeWinPct.toFixed(1)}%
            </div>
          </div>
          <div className="rounded-lg bg-[#081113] border border-[#192C30] py-2">
            <div className="text-[10px] text-slate-400">Nul (X)</div>
            <div className="text-base font-bold text-white mt-0.5">
              {stats.drawPct.toFixed(1)}%
            </div>
          </div>
          <div className="rounded-lg bg-[#081113] border border-[#192C30] py-2">
            <div className="text-[10px] text-rose-400">Extérieur (2)</div>
            <div className="text-base font-bold text-white mt-0.5">
              {stats.awayWinPct.toFixed(1)}%
            </div>
          </div>
        </div>
      </section>

      {/* Frequent Exact Scores */}
      {stats.topExactScores.length > 0 && (
        <section className="rounded-xl bg-[#0C171A] border border-[#1A2F33] p-4 space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
            Scores exacts les plus fréquents
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {stats.topExactScores.map((sc, idx) => (
              <div
                key={sc.score}
                className={`rounded-lg px-3 py-2.5 border flex items-center justify-between ${
                  idx === 0
                    ? 'bg-emerald-500/10 border-emerald-500/50'
                    : 'bg-[#081113] border-[#192C30]'
                }`}
              >
                <span className="font-mono font-extrabold text-white tabular-nums">
                  {sc.score.replace('-', ' : ')}
                </span>
                <span className="text-xs font-mono tabular-nums text-amber-300">
                  {sc.pct.toFixed(1)}% ({sc.count})
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
