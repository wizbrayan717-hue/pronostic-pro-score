import {
  AlertTriangle,
  ArrowLeft,
  Calculator,
  Clock,
  Download,
  History,
  ListChecks,
  Plane,
  Timer,
  Trash2,
  Upload,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  AnalysisSnapshot,
  AviatorTourColor,
  ObservationRecord,
  OffsetPredictionBox,
  RiskCategory,
} from '../types/aviator';
import {
  exportObservationsToCSV,
  exportObservationsToJSON,
  parseImportedFileContent,
} from '../utils/aviatorExportImport';
import {
  AVIATOR_TIME_OFFSETS,
  classifyMultiplier,
  computeDescriptiveAnalysis,
  formatFrenchDateTime,
  formatTimeHM,
  getFloatingCountdownState,
  parseMultiplierInput,
} from '../utils/aviatorStatistics';

interface AviatorAppProps {
  onBackToHub: () => void;
}

type AviatorTab = 'analyse' | 'observations' | 'historique';
type CategoryFilter = 'ALL' | RiskCategory;

const OBS_STORAGE_KEY = 'aviator_predution_observations_v1';
const SNAPSHOTS_STORAGE_KEY = 'aviator_predution_history_v1';
export const GREEN_AVIATOR_LOGO_SRC = '/src/assets/images/green_aviator_plane_logo_1797362553714.jpg';

function getCategoryStyle(category: RiskCategory): {
  badge: string;
  bar: string;
  border: string;
  text: string;
} {
  if (category === 'SAFE') {
    return {
      badge: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
      bar: 'bg-emerald-500',
      border: 'border-emerald-500/35',
      text: 'text-emerald-400',
    };
  }
  if (category === 'MOYEN') {
    return {
      badge: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
      bar: 'bg-amber-500',
      border: 'border-amber-500/35',
      text: 'text-amber-400',
    };
  }
  return {
    badge: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
    bar: 'bg-rose-500',
    border: 'border-rose-500/35',
    text: 'text-rose-400',
  };
}

function getTourColorStyle(color: AviatorTourColor): {
  badge: string;
  solid: string;
  circle: string;
  text: string;
  border: string;
} {
  if (color === 'VERT') {
    return {
      badge: 'bg-emerald-500/25 text-emerald-200 border-emerald-400/60',
      solid: 'bg-emerald-600 text-white',
      circle: 'from-emerald-600 via-emerald-700 to-[#0d3320] ring-emerald-400/75',
      text: 'text-emerald-300',
      border: 'border-emerald-400/60',
    };
  }
  if (color === 'ROSE') {
    return {
      badge: 'bg-pink-500/25 text-pink-200 border-pink-400/60',
      solid: 'bg-pink-600 text-white',
      circle: 'from-pink-600 via-rose-700 to-[#3a1026] ring-pink-400/75',
      text: 'text-pink-300',
      border: 'border-pink-400/60',
    };
  }
  if (color === 'VIOLET') {
    return {
      badge: 'bg-violet-500/25 text-violet-200 border-violet-400/60',
      solid: 'bg-violet-600 text-white',
      circle: 'from-violet-600 via-purple-700 to-[#241145] ring-violet-400/75',
      text: 'text-violet-300',
      border: 'border-violet-400/60',
    };
  }
  return {
    badge: 'bg-blue-500/25 text-blue-200 border-blue-400/60',
    solid: 'bg-blue-600 text-white',
    circle: 'from-blue-600 via-blue-700 to-[#0e2247] ring-blue-400/75',
    text: 'text-blue-300',
    border: 'border-blue-400/60',
  };
}

function getScreenTourTheme(color: AviatorTourColor | null): {
  pageBg: string;
  headerBg: string;
  cardBg: string;
  cardBorder: string;
  navBg: string;
} {
  if (color === 'VERT') {
    return {
      pageBg: 'bg-[#052e1c]',
      headerBg: 'bg-[#063621]/95 border-emerald-400/50',
      cardBg: 'bg-[#094229]',
      cardBorder: 'border-emerald-400/60',
      navBg: 'bg-[#063621]/95 border-emerald-400/50',
    };
  }
  if (color === 'ROSE') {
    return {
      pageBg: 'bg-[#3b0a24]',
      headerBg: 'bg-[#450d2a]/95 border-pink-400/50',
      cardBg: 'bg-[#521033]',
      cardBorder: 'border-pink-400/60',
      navBg: 'bg-[#450d2a]/95 border-pink-400/50',
    };
  }
  if (color === 'VIOLET') {
    return {
      pageBg: 'bg-[#240b47]',
      headerBg: 'bg-[#2b0e54]/95 border-violet-400/50',
      cardBg: 'bg-[#331263]',
      cardBorder: 'border-violet-400/60',
      navBg: 'bg-[#2b0e54]/95 border-violet-400/50',
    };
  }
  if (color === 'BLEU') {
    return {
      pageBg: 'bg-[#091f42]',
      headerBg: 'bg-[#0b254f]/95 border-blue-400/50',
      cardBg: 'bg-[#0f2e61]',
      cardBorder: 'border-blue-400/60',
      navBg: 'bg-[#0b254f]/95 border-blue-400/50',
    };
  }
  return {
    pageBg: 'bg-[#110920]',
    headerBg: 'bg-[#140B24]/95 border-violet-900/60',
    cardBg: 'bg-[#1A1032]',
    cardBorder: 'border-violet-800/60',
    navBg: 'bg-[#140B24]/95 border-violet-900/70',
  };
}

export function AviatorLogo({ sizeClass }: { sizeClass: string }) {
  const [imgError, setImgError] = useState(false);

  if (imgError) {
    return (
      <div
        className={`${sizeClass} rounded-full bg-gradient-to-br from-emerald-500 via-emerald-600 to-green-900 flex items-center justify-center text-white ring-4 ring-emerald-400/60 shadow-lg shrink-0`}
        aria-label="Logo rond vert Prédiction Aviator"
      >
        <Plane className="w-1/2 h-1/2" />
      </div>
    );
  }

  return (
    <img
      src={GREEN_AVIATOR_LOGO_SRC}
      alt="Logo rond vert Prédiction Aviator"
      referrerPolicy="no-referrer"
      onError={() => setImgError(true)}
      className={`${sizeClass} rounded-full object-cover ring-4 ring-emerald-500/75 shadow-lg shrink-0`}
    />
  );
}

export function AviatorApp({ onBackToHub }: AviatorAppProps) {
  const [activeTab, setActiveTab] = useState<AviatorTab>('analyse');

  const [observations, setObservations] = useState<ObservationRecord[]>(() => {
    try {
      const saved = localStorage.getItem(OBS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Ignore invalid storage
    }
    return [];
  });

  const [history, setHistory] = useState<AnalysisSnapshot[]>(() => {
    try {
      const saved = localStorage.getItem(SNAPSHOTS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Ignore invalid storage
    }
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem(OBS_STORAGE_KEY, JSON.stringify(observations));
    } catch {
      // Ignore quota errors
    }
  }, [observations]);

  useEffect(() => {
    try {
      localStorage.setItem(SNAPSHOTS_STORAGE_KEY, JSON.stringify(history));
    } catch {
      // Ignore quota errors
    }
  }, [history]);

  // Analysis form state (manual trigger ONLY)
  const nowInitial = new Date();
  const [hourInput, setHourInput] = useState<string>(String(nowInitial.getHours()).padStart(2, '0'));
  const [minuteInput, setMinuteInput] = useState<string>(String(nowInitial.getMinutes()).padStart(2, '0'));
  const [refMultiplierInput, setRefMultiplierInput] = useState<string>('2.00');
  const [analyseError, setAnalyseError] = useState<string | null>(null);
  const [isDirty, setIsDirty] = useState<boolean>(false);
  const [currentSnapshot, setCurrentSnapshot] = useState<AnalysisSnapshot | null>(null);
  const [selectedOffset, setSelectedOffset] = useState<number>(2);
  const [userPinnedOffset, setUserPinnedOffset] = useState<boolean>(false);

  // Live automatic 1-second clock for the 60s->0s Floating Countdown
  const [nowClock, setNowClock] = useState<Date>(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowClock(new Date());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Observations filter & import state
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('ALL');
  const [searchTime, setSearchTime] = useState<string>('');
  const [importNotice, setImportNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const fillNowForAnalysis = () => {
    const d = new Date();
    setHourInput(String(d.getHours()).padStart(2, '0'));
    setMinuteInput(String(d.getMinutes()).padStart(2, '0'));
    setAnalyseError(null);
    if (currentSnapshot) setIsDirty(true);
  };

  const handleAnalyzeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAnalyseError(null);

    const timeHM = formatTimeHM(hourInput, minuteInput);
    if (!timeHM) {
      setAnalyseError("Veuillez saisir une heure valide (HH entre 00 et 23, MM entre 00 et 59).");
      return;
    }

    const refMult = parseMultiplierInput(refMultiplierInput);
    if (refMult === null) {
      setAnalyseError("Veuillez saisir une cote de référence valide (minimum 1.00).");
      return;
    }

    const snapshot = computeDescriptiveAnalysis(timeHM, refMult, observations);
    const initialCountdown = getFloatingCountdownState(snapshot.offsetBoxes, new Date());
    setCurrentSnapshot(snapshot);
    setSelectedOffset(initialCountdown?.activeBox.offsetMinutes ?? snapshot.offsetBoxes[0]?.offsetMinutes ?? 2);
    setUserPinnedOffset(false);
    setIsDirty(false);
    setHistory((prev) => [snapshot, ...prev.slice(0, 49)]);
  };

  const handleDeleteObservation = (id: string) => {
    setObservations((prev) => prev.filter((o) => o.id !== id));
  };

  const handleClearObservations = () => {
    setObservations([]);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportNotice(null);

    try {
      const content = await file.text();
      const parsed = parseImportedFileContent(content, file.name);
      if (parsed.error || parsed.records.length === 0) {
        setImportNotice({
          type: 'err',
          text: parsed.error ?? "Impossible d'importer ce fichier.",
        });
      } else {
        const importedRecords: ObservationRecord[] = parsed.records.map((rec, idx) => ({
          id: `imp-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
          timeHM: rec.timeHM,
          multiplier: rec.multiplier,
          createdAt: rec.createdAt ?? Date.now() + idx,
          source: rec.source ?? 'import',
        }));
        setObservations((prev) => [...importedRecords, ...prev]);
        setImportNotice({
          type: 'ok',
          text: `${importedRecords.length} observation(s) importée(s) depuis ${parsed.format}.`,
        });
      }
    } catch {
      setImportNotice({ type: 'err', text: 'Erreur lors de la lecture du fichier.' });
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const filteredObservations = useMemo(() => {
    return observations.filter((obs) => {
      if (categoryFilter !== 'ALL' && classifyMultiplier(obs.multiplier) !== categoryFilter) {
        return false;
      }
      if (searchTime.trim() && !obs.timeHM.includes(searchTime.trim())) {
        return false;
      }
      return true;
    });
  }, [observations, categoryFilter, searchTime]);

  const floatingState = useMemo(() => {
    if (!currentSnapshot?.offsetBoxes?.length) return null;
    return getFloatingCountdownState(currentSnapshot.offsetBoxes, nowClock);
  }, [currentSnapshot, nowClock]);

  // Auto-follow the chronological base (+2mn upward) unless user manually clicked another box
  useEffect(() => {
    if (!userPinnedOffset && floatingState?.activeBox) {
      setSelectedOffset(floatingState.activeBox.offsetMinutes);
    }
  }, [userPinnedOffset, floatingState?.activeBox]);

  const activeBox: OffsetPredictionBox | null = useMemo(() => {
    if (!currentSnapshot || !currentSnapshot.offsetBoxes?.length) return null;
    return (
      currentSnapshot.offsetBoxes.find((b) => b.offsetMinutes === selectedOffset) ??
      currentSnapshot.offsetBoxes[0]
    );
  }, [currentSnapshot, selectedOffset]);

  const navItems: { id: AviatorTab; label: string }[] = [
    { id: 'analyse', label: 'Analyse Aviator' },
    { id: 'observations', label: `Observations (${observations.length})` },
    { id: 'historique', label: `Historique (${history.length})` },
  ];

  const activeTourStyle = activeBox ? getTourColorStyle(activeBox.tourColor) : getTourColorStyle('VERT');
  const activeScreenColor: AviatorTourColor | null =
    currentSnapshot &&
    floatingState &&
    (floatingState.status === 'RUNNING' || floatingState.status === 'ENTRY_NOW')
      ? floatingState.activeBox.tourColor
      : null;
  const screenTheme = getScreenTourTheme(activeScreenColor);

  return (
    <div className={`min-h-screen flex flex-col text-[#F5F3FF] transition-colors duration-300 ${screenTheme.pageBg}`}>
      {/* Top Bar */}
      <header className={`sticky top-0 z-30 backdrop-blur-md border-b transition-colors duration-300 ${screenTheme.headerBg}`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-4 sm:gap-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBackToHub}
              className="min-h-[38px] px-2.5 py-1.5 text-xs font-semibold text-violet-200 hover:text-white bg-violet-950/70 hover:bg-violet-900/80 border border-violet-800/70 rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Tableaux</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('analyse')}
              className="flex items-center gap-2.5 text-sm sm:text-base font-display font-bold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              <AviatorLogo sizeClass="w-8 h-8 ring-2" />
              <span>PRÉDICTION AVIATOR</span>
            </button>
          </div>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'border-emerald-500 text-white font-semibold'
                      : 'border-transparent text-violet-300 hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => exportObservationsToCSV(observations)}
              disabled={observations.length === 0}
              className="min-h-[40px] px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Exporter CSV</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 pb-36 md:pb-24 space-y-6">
        {/* Hero Banner with Large Green Round Aviator Logo */}
        <section className={`border rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row items-center gap-5 sm:gap-7 transition-colors duration-300 ${screenTheme.cardBg} ${screenTheme.cardBorder}`}>
          <AviatorLogo sizeClass="w-28 h-28 sm:w-36 sm:h-36" />
          <div className="text-center sm:text-left space-y-2">
            <div className="text-xs font-medium text-emerald-400">
              AVIATOR PREDUTION · Bases +2mn, +3mn, +5mn, +7mn, +8mn, +10mn
            </div>
            <h1 className="text-2xl sm:text-3xl font-display font-bold tracking-tight text-white">
              Prédiction Aviator (VERT · ROSE · VIOLET · BLEU)
            </h1>
            <p className="text-sm text-violet-200/85 max-w-2xl">
              L'heure vita calcule misy segondra (HH:MM:SS), loko tour (VERT ≥95%, ROSE ≥80%, VIOLET ≥50%, BLEU ≤49%), Minimum Safe ambony, Moyen Safe, Risque, Confiance Indice 99.8% ary Floating Clock 60s → 0s mandeha automatique manaraka ny base.
            </p>
          </div>
        </section>

        {activeTab === 'analyse' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Form (5 cols): Strictly Manual "Analyse Aviator" Trigger */}
            <div className="lg:col-span-5 space-y-5">
              <form
                onSubmit={handleAnalyzeSubmit}
                className={`border rounded-2xl p-5 sm:p-6 space-y-5 transition-colors duration-300 ${screenTheme.cardBg} ${screenTheme.cardBorder}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-bold text-white flex items-center gap-2">
                    <Calculator className="w-4 h-4 text-emerald-400" />
                    <span>Saisie Heure & Cote</span>
                  </h2>
                  <button
                    type="button"
                    onClick={fillNowForAnalysis}
                    className="min-h-[34px] px-2.5 text-xs font-semibold text-emerald-300 hover:text-emerald-200 bg-emerald-950/60 border border-emerald-700/50 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Clock className="w-3.5 h-3.5" />
                    <span>Maintenant</span>
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label htmlFor="aviatorHour" className="block text-xs font-semibold text-violet-200 mb-1">
                      Heure (HH)
                    </label>
                    <input
                      id="aviatorHour"
                      type="text"
                      inputMode="numeric"
                      maxLength={2}
                      value={hourInput}
                      onChange={(e) => {
                        setHourInput(e.target.value);
                        setAnalyseError(null);
                        if (currentSnapshot) setIsDirty(true);
                      }}
                      placeholder="12"
                      className="w-full min-h-[46px] px-3 py-2 text-center font-mono text-base font-bold text-white bg-[#110920] border border-violet-700/70 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                  <div>
                    <label htmlFor="aviatorMinute" className="block text-xs font-semibold text-violet-200 mb-1">
                      Minute (MM)
                    </label>
                    <input
                      id="aviatorMinute"
                      type="text"
                      inputMode="numeric"
                      maxLength={2}
                      value={minuteInput}
                      onChange={(e) => {
                        setMinuteInput(e.target.value);
                        setAnalyseError(null);
                        if (currentSnapshot) setIsDirty(true);
                      }}
                      placeholder="02"
                      className="w-full min-h-[46px] px-3 py-2 text-center font-mono text-base font-bold text-white bg-[#110920] border border-violet-700/70 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                  <div>
                    <label htmlFor="aviatorRefMult" className="block text-xs font-semibold text-violet-200 mb-1">
                      Cote Base (x)
                    </label>
                    <input
                      id="aviatorRefMult"
                      type="text"
                      inputMode="decimal"
                      value={refMultiplierInput}
                      onChange={(e) => {
                        setRefMultiplierInput(e.target.value);
                        setAnalyseError(null);
                        if (currentSnapshot) setIsDirty(true);
                      }}
                      placeholder="2.00"
                      className="w-full min-h-[46px] px-3 py-2 text-center font-mono text-base font-bold text-emerald-300 bg-[#110920] border border-emerald-600/70 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                </div>

                {/* Display the 6 bases used (+2mn, +3mn, +5mn, +7mn, +8mn, +10mn) */}
                <div className="p-3.5 rounded-xl bg-[#110920] border border-violet-800/60 space-y-2">
                  <div className="text-[11px] font-semibold text-violet-300">
                    Bases de calcul Aviator (6 intervalles) :
                  </div>
                  <div className="grid grid-cols-6 gap-1.5 text-center font-mono text-xs font-bold">
                    {AVIATOR_TIME_OFFSETS.map((off) => (
                      <div
                        key={off}
                        className="py-1.5 rounded-md bg-violet-950/70 border border-violet-700/60 text-emerald-300"
                      >
                        +{off}mn
                      </div>
                    ))}
                  </div>
                </div>

                {/* Legend of Tour Colors */}
                <div className="grid grid-cols-2 gap-2 text-[11px] font-mono">
                  <div className="px-2.5 py-1.5 rounded-lg bg-emerald-950/60 border border-emerald-500/40 text-emerald-200">
                    VERT : ≥ 95%
                  </div>
                  <div className="px-2.5 py-1.5 rounded-lg bg-pink-950/60 border border-pink-500/40 text-pink-200">
                    ROSE : 80% – 94%
                  </div>
                  <div className="px-2.5 py-1.5 rounded-lg bg-violet-950/60 border border-violet-500/40 text-violet-200">
                    VIOLET : 50% – 79%
                  </div>
                  <div className="px-2.5 py-1.5 rounded-lg bg-blue-950/60 border border-blue-500/40 text-blue-200">
                    BLEU : ≤ 49%
                  </div>
                </div>

                {analyseError && (
                  <div
                    role="alert"
                    className="p-3 rounded-lg bg-rose-950/70 border border-rose-500/50 text-xs text-rose-200"
                  >
                    {analyseError}
                  </div>
                )}

                {/* Manual Trigger ONLY: Analyse Aviator */}
                <button
                  type="submit"
                  className="w-full min-h-[50px] px-4 py-3 bg-emerald-600 hover:bg-emerald-500 active:scale-[0.99] text-white text-sm font-extrabold rounded-xl inline-flex items-center justify-center gap-2 transition-all cursor-pointer"
                >
                  <Calculator className="w-4 h-4" />
                  <span>Analyse Aviator</span>
                </button>
              </form>
            </div>

            {/* Right Results Panel (7 cols) */}
            <div className={`lg:col-span-7 border rounded-2xl p-5 sm:p-6 space-y-6 transition-colors duration-300 ${screenTheme.cardBg} ${screenTheme.cardBorder}`}>
              {isDirty && (
                <div className="p-3.5 rounded-xl bg-amber-950/60 border border-amber-500/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <span className="text-xs font-medium text-amber-200">
                    Heure na cote novaina : tsindrio <strong className="text-white">« Analyse Aviator »</strong> hamoahana ny vokatra vaovao.
                  </span>
                  <button
                    type="button"
                    onClick={handleAnalyzeSubmit}
                    className="min-h-[36px] px-3.5 py-1.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    <Calculator className="w-3.5 h-3.5" />
                    <span>Analyse Aviator</span>
                  </button>
                </div>
              )}

              {!currentSnapshot || !activeBox ? (
                <div className="py-12 text-center space-y-5">
                  <div className="flex justify-center">
                    <div className="w-56 h-56 rounded-full border-2 border-dashed border-emerald-500/50 bg-emerald-950/20 flex flex-col items-center justify-center p-6 space-y-2">
                      <span className="text-xs font-bold text-emerald-300">SAFE AVIATOR</span>
                      <div className="text-xs font-mono text-violet-300 space-y-1">
                        <div>Minimum : ? %</div>
                        <div>Moyen Safe : ? %</div>
                        <div>Risque : ? %</div>
                      </div>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <h3 className="text-lg font-bold text-white">
                      Vonona ny Analyse Aviator
                    </h3>
                    <p className="text-sm text-violet-200/80 max-w-md mx-auto">
                      Ampidiro ny ora (H:M) sy ny cote base, avy eo tsindrio{' '}
                      <span className="font-bold text-emerald-400">« Analyse Aviator »</span> raha hamoaka ny ora misy segondra (HH:MM:SS), loko tour (VERT / ROSE / VIOLET / BLEU), ny ronde lehibe SAFE ary ny floating clock (60s → 0s).
                    </p>
                  </div>
                </div>
              ) : (
                <>
                  {/* Top Summary Header with Calculated HH:MM:SS + Tour Color */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-violet-800/60">
                    <div>
                      <div className="text-xs text-violet-300 font-mono">
                        Ora base {currentSnapshot.timeHM} · Cote {currentSnapshot.referenceMultiplier.toFixed(2)}x · Base {activeBox.label}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-2.5">
                        <h3 className="text-xl sm:text-2xl font-bold text-white font-mono">
                          {activeBox.predictedTimeHMS}
                        </h3>
                        <span
                          className={`text-xs font-mono font-extrabold px-3 py-1 rounded-full border ${activeTourStyle.badge}`}
                        >
                          TOUR {activeBox.tourColor} · {activeBox.tourPct.toFixed(1)}%
                        </span>
                      </div>
                    </div>
                    <div className="text-left sm:text-right">
                      <div className="text-[11px] text-violet-300">Confiance Indice</div>
                      <div className="text-2xl font-extrabold font-mono text-emerald-400">
                        {activeBox.confidenceIndex.toFixed(1)}%
                      </div>
                    </div>
                  </div>

                  {/* Finished analysis banner when all tours (+2..+10mn) are done */}
                  {floatingState?.status === 'FINISHED' && (
                    <div className="p-3 rounded-xl bg-white/5 border border-violet-400/40 text-xs text-violet-100 text-center font-medium">
                      Vita daholo ny tour tamin'ity analyse ity — niverina tamin'ny toerany ny efijery ary miandry analyse manaraka indray.
                    </div>
                  )}

                  {/* BLEU-ONLY Rafale Warning Banner (STRICTLY only when activeBox is BLEU) */}
                  {activeBox.tourColor === 'BLEU' && (
                    <div
                      role="alert"
                      className="p-3.5 rounded-xl bg-blue-950/90 border-2 border-blue-400/80 text-blue-100 flex items-start gap-2.5 text-xs"
                    >
                      <AlertTriangle className="w-4 h-4 text-blue-300 shrink-0 mt-0.5" />
                      <div>
                        <div className="font-extrabold text-blue-200">
                          Fampitandremana Rafale · Tour BLEU ({activeBox.tourPct.toFixed(1)}%)
                        </div>
                        <div className="mt-0.5 font-medium text-blue-100">
                          Ratsiratsy ny tour ao anatin'ity boaty manga ity : miala{' '}
                          <strong className="text-white underline">
                            Bleu {activeBox.bleuSkipCount ?? 3}
                          </strong>{' '}
                          aloha ao anatin'ny rafale vao miditra!
                        </div>
                      </div>
                    </div>
                  )}

                  {/* LARGE ROUND CIRCLE (Ronde lehibe) with Minimum %, Moyen Safe %, Risque % */}
                  <div className="flex flex-col items-center text-center space-y-4 py-2">
                    <div
                      className={`w-64 h-64 sm:w-72 sm:h-72 rounded-full bg-gradient-to-b ${activeTourStyle.circle} text-white ring-4 shadow-xl flex flex-col items-center justify-center px-6 space-y-2.5`}
                    >
                      <div className="space-y-0.5">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-white/90">
                          {activeBox.predictedTimeHMS} · {activeBox.label}
                        </div>
                        <div className="text-xs font-mono font-extrabold px-2.5 py-0.5 rounded-full bg-black/30 inline-block">
                          TOUR {activeBox.tourColor} ({activeBox.tourPct.toFixed(1)}%)
                        </div>
                      </div>

                      <div className="w-full space-y-2 text-center font-mono">
                        <div className="pb-1.5 border-b border-white/15">
                          <div className="text-[11px] font-sans font-semibold text-emerald-200">
                            Minimum Safe
                          </div>
                          <div className="text-lg sm:text-xl font-extrabold text-white">
                            {activeBox.minimumSafeMultiplier.toFixed(2)}x · {activeBox.minimumSafePct.toFixed(1)}%
                          </div>
                        </div>

                        <div className="pb-1.5 border-b border-white/15">
                          <div className="text-[11px] font-sans font-semibold text-amber-200">
                            Moyen Safe
                          </div>
                          <div className="text-lg sm:text-xl font-extrabold text-amber-300">
                            {activeBox.moyenSafeMultiplier.toFixed(2)}x · {activeBox.moyenSafePct.toFixed(1)}%
                          </div>
                        </div>

                        <div>
                          <div className="text-[11px] font-sans font-semibold text-rose-200">
                            Risque
                          </div>
                          <div className="text-lg sm:text-xl font-extrabold text-rose-300">
                            {activeBox.risqueMultiplier.toFixed(2)}x · {activeBox.risquePct.toFixed(1)}%
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Confiance Indice Directly Underneath the Large Circle */}
                    <div className="w-full max-w-md p-3.5 rounded-xl bg-[#110920] border border-emerald-500/40 flex items-center justify-between gap-4">
                      <div className="text-left">
                        <div className="text-xs font-bold text-emerald-300">
                          Confiance Indice (Max 99.8%)
                        </div>
                        <div className="text-[11px] text-violet-300">
                          {activeBox.label} · {activeBox.predictedTimeHMS} · Tour {activeBox.tourColor}
                        </div>
                      </div>
                      <div className="text-2xl sm:text-3xl font-extrabold font-mono text-emerald-400 shrink-0">
                        {activeBox.confidenceIndex.toFixed(1)}%
                      </div>
                    </div>
                  </div>

                  {/* 6 INDIVIDUAL BOXES (+2mn, +3mn, +5mn, +7mn, +8mn, +10mn) with Predicted HH:MM:SS + Tour Color + SAFE underneath */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-violet-200">
                        L'heure vita prédiction (HH:MM:SS) & Tour isaky ny base
                      </h4>
                      {userPinnedOffset && floatingState ? (
                        <button
                          type="button"
                          onClick={() => {
                            setUserPinnedOffset(false);
                            setSelectedOffset(floatingState.activeBox.offsetMinutes);
                          }}
                          className="text-[11px] font-semibold text-emerald-300 hover:text-emerald-200 underline cursor-pointer"
                        >
                          Araho ny rebours ({floatingState.activeBox.label})
                        </button>
                      ) : (
                        <span className="text-[11px] text-violet-300">Tsindrio raha hisafidy</span>
                      )}
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                      {currentSnapshot.offsetBoxes.map((box) => {
                        const isSelected = box.offsetMinutes === activeBox.offsetMinutes;
                        const isFloatingTracked = floatingState?.activeBox.offsetMinutes === box.offsetMinutes && floatingState.status !== 'FINISHED';
                        const boxTourStyle = getTourColorStyle(box.tourColor);
                        return (
                          <button
                            key={box.offsetMinutes}
                            type="button"
                            onClick={() => {
                              setSelectedOffset(box.offsetMinutes);
                              setUserPinnedOffset(true);
                            }}
                            className={`p-3.5 rounded-xl border text-center transition-all cursor-pointer space-y-1.5 ${
                              isSelected
                                ? 'bg-emerald-950/75 border-emerald-400 ring-2 ring-emerald-500/40'
                                : isFloatingTracked
                                  ? 'bg-[#171234] border-emerald-500/60'
                                  : 'bg-[#110920] border-violet-800/70 hover:border-emerald-500/60'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1 text-[11px] font-mono">
                              <span className="font-bold text-emerald-300">{box.label}</span>
                              <span className={`px-1.5 py-0.5 rounded border text-[10px] font-extrabold ${boxTourStyle.badge}`}>
                                {box.tourColor} {box.tourPct.toFixed(0)}%
                              </span>
                            </div>

                            {/* Calculated Time with Seconds inside Box */}
                            <div className="text-xl sm:text-2xl font-extrabold font-mono text-white">
                              {box.predictedTimeHMS}
                            </div>

                            {/* SAFE predicted by that time right underneath */}
                            <div className="pt-1 border-t border-violet-800/60 text-xs font-mono space-y-0.5">
                              <div className="font-bold text-emerald-400">
                                Min {box.minimumSafeMultiplier.toFixed(2)}x ({box.minimumSafePct.toFixed(1)}%)
                              </div>
                              <div className="text-[11px] text-amber-300">
                                Moyen {box.moyenSafeMultiplier.toFixed(2)}x ({box.moyenSafePct.toFixed(1)}%)
                              </div>
                              <div className="text-[11px] text-rose-300">
                                Risque {box.risqueMultiplier.toFixed(2)}x ({box.risquePct.toFixed(1)}%)
                              </div>
                            </div>

                            {/* Warning strictly inside BLEU boxes only */}
                            {box.tourColor === 'BLEU' && (
                              <div className="mt-1.5 px-2 py-1 rounded-md bg-blue-950/90 border border-blue-400/70 text-[10px] font-bold text-blue-200 leading-snug">
                                Tandremo Rafale : miala Bleu {box.bleuSkipCount ?? 3} vao miditra
                              </div>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {activeTab === 'observations' && (
          <section className="bg-[#1A1032] border border-violet-800/60 rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-white">Base d'Observations Aviator</h2>
                <p className="text-xs text-violet-300">
                  {observations.length} observation(s) · Import/Export JSON & CSV
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,.csv,application/json,text/csv"
                  onChange={handleImportFile}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[40px] px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Importer JSON/CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() => exportObservationsToJSON(observations)}
                  disabled={observations.length === 0}
                  className="min-h-[40px] px-3 py-2 text-xs font-semibold text-violet-100 bg-violet-900/70 hover:bg-violet-800 disabled:opacity-40 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>JSON</span>
                </button>
                <button
                  type="button"
                  onClick={() => exportObservationsToCSV(observations)}
                  disabled={observations.length === 0}
                  className="min-h-[40px] px-3 py-2 text-xs font-semibold text-violet-100 bg-violet-900/70 hover:bg-violet-800 disabled:opacity-40 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>CSV</span>
                </button>
                {observations.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearObservations}
                    className="min-h-[40px] px-3 py-2 text-xs font-semibold text-rose-200 bg-rose-950/70 hover:bg-rose-900/80 border border-rose-700/50 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Vider</span>
                  </button>
                )}
              </div>
            </div>

            {importNotice && (
              <div
                className={`p-3 rounded-xl text-xs border ${
                  importNotice.type === 'ok'
                    ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-200'
                    : 'bg-rose-950/60 border-rose-500/40 text-rose-200'
                }`}
              >
                {importNotice.text}
              </div>
            )}

            {/* Filters */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="inline-flex items-center p-1 bg-[#110920] rounded-lg border border-violet-800/60 self-start">
                {(['ALL', 'SAFE', 'MOYEN', 'RISQUE'] as CategoryFilter[]).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={`min-h-[36px] px-3 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                      categoryFilter === cat
                        ? 'bg-emerald-600 text-white'
                        : 'text-violet-300 hover:text-white'
                    }`}
                  >
                    {cat === 'ALL' ? 'Toutes' : cat}
                  </button>
                ))}
              </div>

              <input
                type="text"
                value={searchTime}
                onChange={(e) => setSearchTime(e.target.value)}
                placeholder="Filtrer par heure (ex: 14:)"
                className="min-h-[40px] px-3 py-1.5 text-xs font-mono text-white bg-[#110920] border border-violet-800/70 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            {filteredObservations.length === 0 ? (
              <div className="py-10 text-center text-sm text-violet-300">
                Aucune observation trouvée. Importez un fichier JSON/CSV si vous souhaitez enrichir l'analyse avec votre historique.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-violet-800/70 text-violet-300">
                      <th className="py-2.5 px-3 font-semibold">Heure</th>
                      <th className="py-2.5 px-3 font-semibold">Cote</th>
                      <th className="py-2.5 px-3 font-semibold">Catégorie</th>
                      <th className="py-2.5 px-3 font-semibold">Source</th>
                      <th className="py-2.5 px-3 font-semibold">Date</th>
                      <th className="py-2.5 px-3 text-right font-semibold">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-violet-900/50 font-mono">
                    {filteredObservations.map((obs) => {
                      const cat = classifyMultiplier(obs.multiplier);
                      const st = getCategoryStyle(cat);
                      return (
                        <tr key={obs.id} className="hover:bg-violet-950/40">
                          <td className="py-2.5 px-3 font-bold text-white">{obs.timeHM}</td>
                          <td className="py-2.5 px-3 font-bold text-emerald-300">
                            {obs.multiplier.toFixed(2)}x
                          </td>
                          <td className="py-2.5 px-3">
                            <span className={`px-2 py-0.5 rounded-full border text-[11px] font-bold ${st.badge}`}>
                              {cat}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 font-sans text-violet-300">{obs.source}</td>
                          <td className="py-2.5 px-3 text-violet-300">
                            {formatFrenchDateTime(obs.createdAt)}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <button
                              type="button"
                              onClick={() => handleDeleteObservation(obs.id)}
                              className="p-1.5 text-rose-300 hover:text-rose-200 hover:bg-rose-950/70 rounded-md cursor-pointer"
                              aria-label="Supprimer cette observation"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {activeTab === 'historique' && (
          <section className="bg-[#1A1032] border border-violet-800/60 rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-white">Historique des Analyses</h2>
                <p className="text-xs text-violet-300">
                  {history.length} analyse(s) enregistrée(s)
                </p>
              </div>
              {history.length > 0 && (
                <button
                  type="button"
                  onClick={() => setHistory([])}
                  className="min-h-[38px] px-3 py-1.5 text-xs font-semibold text-rose-200 bg-rose-950/70 hover:bg-rose-900/80 border border-rose-700/50 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Tout effacer</span>
                </button>
              )}
            </div>

            {history.length === 0 ? (
              <div className="py-10 text-center text-sm text-violet-300">
                Aucune analyse enregistrée pour le moment.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {history.map((snap) => {
                  const boxes = snap.offsetBoxes ?? [];
                  const bestBox = boxes.find((b) => b.isBestOffset) ?? boxes[0];
                  const hasUpgraded = Boolean(bestBox?.predictedTimeHMS && bestBox?.tourColor);
                  return (
                    <div
                      key={snap.id}
                      className="p-4 rounded-xl bg-[#110920] border border-violet-800/60 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="font-mono text-sm font-bold text-white">
                          Base {snap.timeHM} · Cote {snap.referenceMultiplier.toFixed(2)}x
                        </div>
                        {bestBox && (
                          <span className="px-2 py-0.5 rounded-full border border-emerald-500/40 bg-emerald-500/20 text-emerald-300 text-[11px] font-mono font-bold">
                            {bestBox.predictedTimeHMS ?? bestBox.predictedTimeHM} · {bestBox.confidenceIndex.toFixed(1)}%
                          </span>
                        )}
                      </div>
                      {bestBox && (
                        <div className="text-[11px] font-mono text-violet-200 flex items-center justify-between">
                          <span className="text-emerald-300">Min {bestBox.minimumSafeMultiplier}x ({bestBox.minimumSafePct}%)</span>
                          <span className="text-amber-300">Moyen {bestBox.moyenSafePct}%</span>
                          <span className="text-rose-300">Risque {bestBox.risquePct}%</span>
                        </div>
                      )}
                      <div className="flex items-center justify-between pt-2 border-t border-violet-900/60">
                        <span className="text-[11px] text-violet-400">{formatFrenchDateTime(snap.createdAt)}</span>
                        <button
                          type="button"
                          onClick={() => {
                            const upgraded = hasUpgraded
                              ? snap
                              : computeDescriptiveAnalysis(snap.timeHM, snap.referenceMultiplier, observations);
                            setCurrentSnapshot(upgraded);
                            setSelectedOffset(upgraded.bestOffsetMinutes);
                            setIsDirty(false);
                            setActiveTab('analyse');
                          }}
                          className="min-h-[34px] px-3 py-1 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg cursor-pointer"
                        >
                          Afficher
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </main>

      {/* AUTOMATIC FLOATING CLOCK — SECONDS ONLY (60s -> 0s), CHRONOLOGICAL +2mn..+10mn, AUTO-PAUSE BETWEEN BASES */}
      {currentSnapshot && floatingState && (() => {
        const { status, secondsDisplay, activeBox: trackedBox } = floatingState;
        const trackedTourStyle = getTourColorStyle(trackedBox.tourColor);
        const isRunning = status === 'RUNNING';
        const isEntryNow = status === 'ENTRY_NOW';
        const isPaused = status === 'PAUSED';
        const isFinished = status === 'FINISHED';

        return (
          <aside
            aria-label="Floating clock compte à rebours en secondes 60 à 0"
            className={`fixed bottom-20 right-3 md:bottom-4 md:right-4 z-40 rounded-xl border px-3 py-2 shadow-lg backdrop-blur-md flex items-center gap-2.5 ${
              isEntryNow
                ? 'bg-emerald-950/95 border-emerald-400 text-emerald-50'
                : isRunning
                  ? 'bg-[#140B24]/95 border-emerald-500/80 text-white'
                  : isPaused
                    ? 'bg-[#140B24]/95 border-amber-400/70 text-white'
                    : 'bg-rose-950/95 border-rose-500/80 text-rose-100'
            }`}
          >
            <Timer
              className={`w-4 h-4 shrink-0 ${
                isEntryNow
                  ? 'text-emerald-300'
                  : isRunning
                    ? 'text-emerald-400'
                    : isPaused
                      ? 'text-amber-300'
                      : 'text-rose-400'
              }`}
            />
            <div className="leading-tight">
              <div className="flex items-center gap-1.5 text-[10px] font-bold text-violet-200">
                <span>
                  {isPaused
                    ? `Mijanona · ${trackedBox.label}`
                    : isFinished
                      ? 'Tapitra'
                      : trackedBox.label}
                </span>
                <span className={`px-1 py-0.2 rounded border font-mono text-[9px] ${trackedTourStyle.badge}`}>
                  {trackedBox.tourColor}
                </span>
              </div>
              <div className="flex items-baseline gap-2 font-mono tabular-nums mt-0.5">
                <span
                  className={`text-lg sm:text-xl font-extrabold ${
                    isEntryNow
                      ? 'text-emerald-300'
                      : isRunning
                        ? 'text-emerald-400'
                        : isPaused
                          ? 'text-amber-300'
                          : 'text-rose-300'
                  }`}
                >
                  {String(secondsDisplay).padStart(2, '0')}s
                </span>
                <span
                  className={`text-[10px] font-sans font-bold ${
                    isEntryNow
                      ? 'text-emerald-300'
                      : isPaused
                        ? 'text-amber-200'
                        : isFinished
                          ? 'text-rose-300'
                          : 'text-emerald-300'
                  }`}
                >
                  {isEntryNow
                    ? `MIDIRA! (${trackedBox.predictedTimeHMS})`
                    : isPaused
                      ? `Miandry ${trackedBox.predictedTimeHMS}`
                      : isFinished
                        ? 'Avereno'
                        : trackedBox.predictedTimeHMS}
                </span>
              </div>
            </div>
          </aside>
        );
      })()}

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Navigation Aviator mobile"
        className={`md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 backdrop-blur-md border-t grid grid-cols-4 items-center transition-colors duration-300 ${screenTheme.navBg}`}
      >
        <button
          type="button"
          onClick={onBackToHub}
          className="min-h-[48px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium text-violet-300"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Tableaux</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('analyse')}
          className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
            activeTab === 'analyse' ? 'text-emerald-400 font-semibold' : 'text-violet-300'
          }`}
        >
          <Calculator className="w-4 h-4" />
          <span>Analyse</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('observations')}
          className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
            activeTab === 'observations' ? 'text-emerald-400 font-semibold' : 'text-violet-300'
          }`}
        >
          <ListChecks className="w-4 h-4" />
          <span>Obs ({observations.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('historique')}
          className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
            activeTab === 'historique' ? 'text-emerald-400 font-semibold' : 'text-violet-300'
          }`}
        >
          <History className="w-4 h-4" />
          <span>Historique</span>
        </button>
      </nav>
    </div>
  );
}
