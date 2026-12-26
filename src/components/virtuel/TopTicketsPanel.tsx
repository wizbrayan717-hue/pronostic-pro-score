import { SuggestedTicket } from '../../types/bet261';

interface TopTicketsPanelProps {
  tickets: SuggestedTicket[];
  leagueName: string;
  roundNumber: number;
}

export function TopTicketsPanel({ tickets, leagueName, roundNumber }: TopTicketsPanelProps) {
  if (!tickets || tickets.length === 0) return null;

  return (
    <section className="rounded-xl bg-[#0D1614] border border-amber-500/50 overflow-hidden shadow-lg">
      {/* Header matching Screenshot #2: gold-rimmed combined tickets */}
      <div className="px-3.5 py-2 flex items-center justify-between gap-2 border-b border-amber-500/25">
        <div className="flex items-center gap-2 text-xs font-bold text-amber-300 truncate">
          <span className="inline-flex items-center gap-1" aria-hidden="true">
            <span className="w-2 h-2 rounded-full bg-rose-500" />
            <span className="w-2 h-2 rounded-full bg-amber-400" />
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
          </span>
          <span className="truncate">
            Tickets API · {leagueName} J{roundNumber}
          </span>
        </div>
        <span className="text-[11px] font-mono text-amber-200/80 shrink-0">
          {tickets.length} {tickets.length > 1 ? 'tickets' : 'ticket'}
        </span>
      </div>

      <div className="p-2.5 space-y-2">
        {tickets.map((ticket) => (
          <div
            key={ticket.id}
            className="rounded-lg bg-[#081211] border border-[#1E332F] p-2.5 space-y-1.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="text-[11px] font-mono font-bold text-emerald-400 truncate">
                {ticket.title} · <span className="text-slate-400 font-sans font-medium">{ticket.subtitle}</span>
              </div>
              <span className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-400/50 text-amber-300 text-xs font-mono font-extrabold tabular-nums shrink-0">
                @{ticket.combinedOdds.toFixed(2)}
              </span>
            </div>

            <div className="divide-y divide-[#132422] text-[11px]">
              {ticket.selections.map((sel) => (
                <div
                  key={`${ticket.id}-${sel.matchId}`}
                  className="py-1 flex items-center justify-between gap-2"
                >
                  <span className="text-slate-200 font-semibold truncate">{sel.matchName}</span>
                  <div className="flex items-center gap-1.5 font-mono tabular-nums shrink-0">
                    <span className="text-slate-400 hidden sm:inline">{sel.marketLabel}</span>
                    <span className="text-emerald-300 font-bold">{sel.pickLabel}</span>
                    <span className="text-amber-300 font-bold">@{sel.odds.toFixed(2)}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
