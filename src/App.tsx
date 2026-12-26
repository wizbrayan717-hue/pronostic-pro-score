import { ArrowRight, Lock } from 'lucide-react';
import { Suspense, lazy, useState } from 'react';
import { AccessGate } from './components/AccessGate';

const VirtuelFootballApp = lazy(() =>
  import('./components/VirtuelFootballApp').then((m) => ({ default: m.VirtuelFootballApp }))
);
const AviatorApp = lazy(() =>
  import('./components/AviatorApp').then((m) => ({ default: m.AviatorApp }))
);

type AppModule = 'hub' | 'virtuel' | 'aviator';
const SESSION_UNLOCK_KEY = 'wiz_brayan_access_unlocked_v1';

function ModuleFallback() {
  return (
    <div className="min-h-screen w-full bg-[#040C09] flex items-center justify-center">
      <div className="w-8 h-8 rounded-full border-2 border-emerald-400/30 border-t-emerald-400 animate-spin" />
    </div>
  );
}

export default function App() {
  const [unlocked, setUnlocked] = useState<boolean>(() => {
    try {
      return window.sessionStorage.getItem(SESSION_UNLOCK_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [activeModule, setActiveModule] = useState<AppModule>('hub');

  const handleUnlock = () => {
    try {
      window.sessionStorage.setItem(SESSION_UNLOCK_KEY, '1');
    } catch {
      // Ignore storage errors
    }
    setUnlocked(true);
  };

  const handleLock = () => {
    try {
      window.sessionStorage.removeItem(SESSION_UNLOCK_KEY);
    } catch {
      // Ignore storage errors
    }
    setActiveModule('hub');
    setUnlocked(false);
  };

  if (!unlocked) {
    return <AccessGate onUnlock={handleUnlock} />;
  }

  if (activeModule === 'virtuel') {
    return (
      <Suspense fallback={<ModuleFallback />}>
        <VirtuelFootballApp onBackToHub={() => setActiveModule('hub')} />
      </Suspense>
    );
  }

  if (activeModule === 'aviator') {
    return (
      <Suspense fallback={<ModuleFallback />}>
        <AviatorApp onBackToHub={() => setActiveModule('hub')} />
      </Suspense>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#040C09] text-slate-100">
      {/* Compact Dark Header */}
      <header className="bg-[#06120D] border-b border-emerald-500/20">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="text-base sm:text-lg font-display font-extrabold tracking-wide text-emerald-400 whitespace-nowrap shrink-0 [text-shadow:0_0_12px_rgba(52,211,153,0.45)]">
            PREDUCTION WIZ BRAYAN
          </div>

          <button
            type="button"
            onClick={handleLock}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-500/35 bg-[#0A1F16] hover:bg-[#102E21] text-xs font-semibold text-emerald-200 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Verrouiller</span>
          </button>
        </div>
      </header>

      {/* Main Two-Card Hub */}
      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-12 flex flex-col justify-center">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-stretch">
          {/* Virtuel Football */}
          <article className="bg-[#071314] border border-amber-500/45 rounded-2xl p-6 flex flex-col items-center text-center justify-between gap-5 text-slate-100">
            <div className="space-y-4 flex flex-col items-center">
              <div className="w-32 h-32 sm:w-40 sm:h-40 rounded-3xl bg-[#091618] border border-amber-400/75 overflow-hidden shrink-0">
                <img
                  src="/assets/virtuel-logo.jpg"
                  alt="Virtuel Football"
                  width={160}
                  height={160}
                  decoding="async"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="space-y-1.5">
                <h2 className="text-2xl font-display font-bold text-white">
                  Virtuel Football
                </h2>
                <p className="text-sm text-slate-300 max-w-xs">
                  9 ligues en direct · Classement, résultats, stats & prédictions API.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setActiveModule('virtuel')}
              className="w-full min-h-[48px] px-6 py-3 bg-amber-500 hover:bg-amber-400 text-[#061012] text-sm font-bold rounded-xl inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <span>Ouvrir</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </article>

          {/* Prédiction Aviator */}
          <article className="bg-[#120A20] border border-emerald-500/45 rounded-2xl p-6 flex flex-col items-center text-center justify-between gap-5 text-[#F5F3FF]">
            <div className="space-y-4 flex flex-col items-center">
              <div className="w-32 h-32 sm:w-40 sm:h-40 rounded-full bg-[#091618] border-2 border-emerald-400/75 overflow-hidden shrink-0">
                <img
                  src="/assets/aviator-logo.jpg"
                  alt="Prédiction Aviator"
                  width={160}
                  height={160}
                  decoding="async"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="space-y-1.5">
                <h2 className="text-2xl font-display font-bold text-white">
                  Prédiction Aviator
                </h2>
                <p className="text-sm text-violet-200/85 max-w-xs">
                  Analyse horaire H:M, SAFE / MOYEN / RISQUE & historique.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setActiveModule('aviator')}
              className="w-full min-h-[48px] px-6 py-3 bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold rounded-xl inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <span>Ouvrir</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </article>
        </div>
      </main>
    </div>
  );
}
