import { ArrowLeft, Trophy } from 'lucide-react';
import { useState } from 'react';
import { PredictionCalculator } from './PredictionCalculator';

interface VirtuelFootballAppProps {
  onBackToHub: () => void;
}

export const LOGO_BALL_SRC = '/src/assets/images/pink_soccer_ball_logo_1796703839216.jpg';

export function PinkBallLogo({ sizeClass }: { sizeClass: string }) {
  const [logoError, setLogoError] = useState<boolean>(false);

  if (logoError) {
    return (
      <div
        className={`${sizeClass} rounded-2xl bg-gradient-to-br from-rose-500 via-red-600 to-rose-700 flex items-center justify-center text-white shadow-sm shrink-0`}
        aria-label="Logo ballon Virtuel Football"
      >
        <Trophy className="w-1/2 h-1/2" />
      </div>
    );
  }

  return (
    <img
      src={LOGO_BALL_SRC}
      alt="Logo ballon Virtuel Football"
      referrerPolicy="no-referrer"
      onError={() => setLogoError(true)}
      className={`${sizeClass} rounded-2xl object-cover ring-2 ring-rose-400/80 shadow-sm shrink-0`}
    />
  );
}

export function VirtuelFootballApp({ onBackToHub }: VirtuelFootballAppProps) {
  return (
    <div className="min-h-screen flex flex-col bg-[#220206] text-white">
      {/* Compact Dark Crimson Header */}
      <header className="sticky top-0 z-30 bg-[#220206]/95 backdrop-blur-md border-b border-[#531018]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBackToHub}
            className="min-h-[44px] px-3 py-2 text-xs font-bold text-rose-100 hover:text-white bg-[#39060D] hover:bg-[#4B0912] border border-[#6E1A24] rounded-xl inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Tableaux</span>
          </button>

          <div className="flex items-center gap-2.5 min-w-0">
            <span className="text-sm sm:text-base font-display font-bold tracking-tight text-white truncate">
              Virtuel Football
            </span>
          </div>

          <div className="text-[11px] font-semibold text-rose-200/80 whitespace-nowrap shrink-0 hidden sm:block">
            En direct du bet · 5 Ligues
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-3.5 sm:px-6 py-4 sm:py-6 pb-10">
        <PredictionCalculator />
      </main>
    </div>
  );
}
