import { ArrowRight } from 'lucide-react';
import { useState } from 'react';
import { AviatorApp, AviatorLogo } from './components/AviatorApp';
import { PinkBallLogo, VirtuelFootballApp } from './components/VirtuelFootballApp';

type AppModule = 'hub' | 'virtuel' | 'aviator';

export default function App() {
  const [activeModule, setActiveModule] = useState<AppModule>('hub');

  if (activeModule === 'virtuel') {
    return <VirtuelFootballApp onBackToHub={() => setActiveModule('hub')} />;
  }

  if (activeModule === 'aviator') {
    return <AviatorApp onBackToHub={() => setActiveModule('hub')} />;
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Top Bar: clean 3-zone header */}
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <div className="text-lg font-display font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            Pronostic Pro Score
          </div>

          <nav className="hidden sm:flex items-center gap-6 text-sm font-medium text-slate-600">
            <button
              type="button"
              onClick={() => setActiveModule('virtuel')}
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Virtuel Football
            </button>
            <button
              type="button"
              onClick={() => setActiveModule('aviator')}
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Prédiction Aviator
            </button>
          </nav>

          <div className="text-xs font-medium text-slate-500 whitespace-nowrap shrink-0">
            2 Tableaux Séparés
          </div>
        </div>
      </header>

      {/* Main Two-Card Hub */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-14 flex flex-col justify-center space-y-8">
        <div className="text-center max-w-2xl mx-auto space-y-2">
          <h1 className="text-2xl sm:text-4xl font-display font-bold tracking-tight text-slate-900 text-balance">
            Choisissez votre espace d'analyse
          </h1>
          <p className="text-sm sm:text-base text-slate-600">
            Deux modules indépendants : ouvrez le calculateur Bet261 Virtuel Football ou le tableau statistique Prédiction Aviator.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
          {/* Tableau 1: Virtuel Football */}
          <article className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 flex flex-col items-center text-center justify-between gap-6">
            <div className="space-y-5 flex flex-col items-center">
              <PinkBallLogo sizeClass="w-36 h-36 sm:w-44 sm:h-44 rounded-full ring-4 ring-pink-200" />
              <div className="space-y-2">
                <div className="text-xs font-semibold text-pink-700">
                  Tableau 1 · Bet261 Virtuel Simple
                </div>
                <h2 className="text-2xl font-display font-bold text-slate-900">
                  Virtuel Football
                </h2>
                <p className="text-sm text-slate-600 max-w-sm">
                  Prédictions en direct sur 5 ligues : English League, Madagascar League, Coupe du Monde, Coupe d'Afrique et Champions League avec cotes 1 X 2, Score Exact et Classement Live.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setActiveModule('virtuel')}
              className="w-full min-h-[48px] px-6 py-3 bg-pink-600 hover:bg-pink-700 text-white text-sm font-bold rounded-xl inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <span>Ouvrir</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </article>

          {/* Tableau 2: Prédiction Aviator (with Large Round Green Aviator Logo) */}
          <article className="bg-[#140B24] border border-emerald-500/40 rounded-2xl p-6 sm:p-8 flex flex-col items-center text-center justify-between gap-6 text-[#F5F3FF]">
            <div className="space-y-5 flex flex-col items-center">
              <AviatorLogo sizeClass="w-36 h-36 sm:w-44 sm:h-44" />
              <div className="space-y-2">
                <div className="text-xs font-semibold text-emerald-400">
                  Tableau 2 · AVIATOR PREDUTION
                </div>
                <h2 className="text-2xl font-display font-bold text-white">
                  Prédiction Aviator
                </h2>
                <p className="text-sm text-violet-200/85 max-w-sm">
                  Analyse statistique descriptive avec saisie manuelle H:M, cote de référence, répartition SAFE / MOYEN / RISQUE, historique et export JSON/CSV.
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

      <footer className="border-t border-slate-200 bg-white py-4">
        <div className="max-w-6xl mx-auto px-6 flex items-center justify-between text-xs text-slate-500">
          <span>Pronostic Pro Score · Virtuel Football</span>
          <span>PRÉDICTION AVIATOR · Analyse Statistique</span>
        </div>
      </footer>
    </div>
  );
}
