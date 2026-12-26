import { TeamStanding } from '../../types/bet261';
import { FormDots } from './FormDots';

export function RankingView({ standings }: { standings: TeamStanding[] }) {
  if (standings.length === 0) {
    return (
      <div className="rounded-xl bg-[#0C171A] border border-[#1A2F33] p-8 text-center text-sm text-slate-400">
        Classement indisponible pour cette ligue pour le moment.
      </div>
    );
  }

  return (
    <section className="rounded-xl bg-[#0C171A] border border-[#1A2F33] overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs sm:text-sm">
          <thead>
            <tr className="bg-[#0F1E22] border-b border-[#1A2F33] text-[11px] font-semibold text-slate-400">
              <th className="py-2.5 pl-3 pr-2 w-10">#</th>
              <th className="py-2.5 px-2">Équipe</th>
              <th className="py-2.5 px-1.5 text-center w-9">J</th>
              <th className="py-2.5 px-1.5 text-center w-9 text-emerald-400">V</th>
              <th className="py-2.5 px-1.5 text-center w-9">N</th>
              <th className="py-2.5 px-1.5 text-center w-9 text-rose-400">D</th>
              <th className="py-2.5 px-2 text-right w-12 text-amber-300">Pts</th>
              <th className="py-2.5 pl-2 pr-3 text-right w-28">Forme (5)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#142529]">
            {standings.map((team) => (
              <tr
                key={`${team.position}-${team.name}`}
                className="hover:bg-[#112126] transition-colors"
              >
                <td
                  className={`py-2.5 pl-3 pr-2 font-mono font-bold tabular-nums ${
                    team.position <= 4 ? 'text-emerald-400' : 'text-slate-400'
                  }`}
                >
                  {team.position}
                </td>
                <td className="py-2.5 px-2 font-semibold text-white truncate max-w-[160px] sm:max-w-none">
                  {team.name}
                </td>
                <td className="py-2.5 px-1.5 text-center font-mono text-slate-300 tabular-nums">
                  {team.played}
                </td>
                <td className="py-2.5 px-1.5 text-center font-mono text-emerald-400 tabular-nums">
                  {team.won}
                </td>
                <td className="py-2.5 px-1.5 text-center font-mono text-slate-400 tabular-nums">
                  {team.draw}
                </td>
                <td className="py-2.5 px-1.5 text-center font-mono text-rose-400 tabular-nums">
                  {team.lost}
                </td>
                <td className="py-2.5 px-2 text-right font-mono font-bold text-amber-300 tabular-nums">
                  {team.points}
                </td>
                <td className="py-2.5 pl-2 pr-3">
                  <div className="flex justify-end">
                    <FormDots form={team.history} size="xs" />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
