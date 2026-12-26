import { Delete, Eye, EyeOff, Lock, ShieldCheck } from 'lucide-react';
import { FormEvent, useEffect, useRef, useState } from 'react';

const DEFAULT_ACCESS_CODE = '203030';
const REQUIRED_CODE = String(
  (import.meta.env.VITE_ACCESS_CODE as string | undefined) || DEFAULT_ACCESS_CODE
).trim();

const MAX_LENGTH = REQUIRED_CODE.length;

interface AccessGateProps {
  onUnlock: () => void;
}

export function AccessGate({ onUnlock }: AccessGateProps) {
  const [code, setCode] = useState('');
  const [showCode, setShowCode] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [shake, setShake] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const triggerError = () => {
    setErrorMsg('Code incorrect. Veuillez réessayer.');
    setShake(true);
    setCode('');
    window.setTimeout(() => setShake(false), 450);
    inputRef.current?.focus();
  };

  const verifyCode = (candidate: string) => {
    const cleaned = candidate.replace(/\D/g, '').trim();
    if (cleaned === REQUIRED_CODE) {
      setErrorMsg(null);
      onUnlock();
      return;
    }
    triggerError();
  };

  const handleDigit = (digit: string) => {
    setErrorMsg(null);
    setCode((prev) => {
      if (prev.length >= MAX_LENGTH) return prev;
      const next = prev + digit;
      if (next.length === MAX_LENGTH) {
        window.setTimeout(() => verifyCode(next), 90);
      }
      return next;
    });
  };

  const handleBackspace = () => {
    setErrorMsg(null);
    setCode((prev) => prev.slice(0, -1));
  };

  const handleClear = () => {
    setErrorMsg(null);
    setCode('');
    inputRef.current?.focus();
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (code.length < MAX_LENGTH) {
      setErrorMsg(`Entrez les ${MAX_LENGTH} chiffres du code.`);
      setShake(true);
      window.setTimeout(() => setShake(false), 450);
      return;
    }
    verifyCode(code);
  };

  const handleInputChange = (val: string) => {
    const digits = val.replace(/\D/g, '').slice(0, MAX_LENGTH);
    setErrorMsg(null);
    setCode(digits);
    if (digits.length === MAX_LENGTH) {
      window.setTimeout(() => verifyCode(digits), 90);
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#040C09] text-slate-100 relative overflow-hidden flex flex-col items-center justify-center px-4 py-8">
      {/* Lightweight CSS radial glow (zero GPU blur layer overhead) */}
      <div
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_18%,rgba(16,185,129,0.22),transparent_52%),radial-gradient(circle_at_50%_92%,rgba(34,197,94,0.12),transparent_48%)]"
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-sm flex flex-col items-center gap-6">
        {/* Large Glowing Bright Green Title requested by user */}
        <div className="text-center space-y-2.5">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-400/60 shadow-[0_0_20px_rgba(16,185,129,0.35)] mb-1">
            <Lock className="w-7 h-7 text-emerald-300" />
          </div>

          <h1
            className="font-display font-black uppercase tracking-wider text-3xl sm:text-4xl leading-[1.08] text-emerald-400 select-none [text-shadow:0_0_18px_rgba(52,211,153,0.75)]"
            aria-label="preduction wiz brayan"
          >
            PREDUCTION
            <br />
            <span className="text-green-300 [text-shadow:0_0_22px_rgba(74,222,128,0.85)]">
              WIZ BRAYAN
            </span>
          </h1>

          <p className="text-xs sm:text-sm text-emerald-100/75 font-medium">
            Entrez le code d'accès
          </p>
        </div>

        {/* Code Entry Card */}
        <form
          onSubmit={handleSubmit}
          className={`w-full rounded-2xl bg-[#071510]/95 border border-emerald-500/40 p-5 shadow-[0_0_40px_rgba(16,185,129,0.18)] space-y-4 transition-transform ${
            shake ? '-translate-x-1.5' : ''
          }`}
        >
          {/* 6-digit visual PIN indicator slots */}
          <div
            className="grid grid-cols-6 gap-2"
            onClick={() => inputRef.current?.focus()}
            role="presentation"
          >
            {Array.from({ length: MAX_LENGTH }).map((_, idx) => {
              const ch = code[idx];
              const isActive = idx === code.length;
              return (
                <div
                  key={idx}
                  className={`h-12 rounded-xl border flex items-center justify-center font-mono text-lg font-extrabold transition-all ${
                    ch
                      ? 'bg-emerald-500/18 border-emerald-400 text-emerald-300 shadow-[0_0_12px_rgba(16,185,129,0.3)]'
                      : isActive
                        ? 'bg-[#040D0A] border-emerald-400/80 ring-2 ring-emerald-400/30'
                        : 'bg-[#040D0A] border-[#16362B] text-slate-600'
                  }`}
                >
                  {ch ? (showCode ? ch : '•') : ''}
                </div>
              );
            })}
          </div>

          {/* Real accessible numeric input for keyboard / phone autofill */}
          <div className="relative flex items-center">
            <input
              ref={inputRef}
              type={showCode ? 'text' : 'password'}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={MAX_LENGTH}
              value={code}
              onChange={(e) => handleInputChange(e.target.value)}
              placeholder={`Code (${MAX_LENGTH} chiffres)`}
              aria-label="Code d'accès"
              className="w-full h-11 pl-3.5 pr-11 rounded-xl bg-[#040D0A] border border-[#1B3D31] focus:border-emerald-400 focus:outline-none text-sm font-mono font-bold tracking-[0.25em] text-center text-emerald-200 placeholder:text-slate-500 placeholder:tracking-normal placeholder:font-sans placeholder:font-normal"
            />
            <button
              type="button"
              onClick={() => setShowCode((v) => !v)}
              aria-label={showCode ? 'Masquer le code' : 'Afficher le code'}
              className="absolute right-2.5 p-1.5 rounded-lg text-emerald-300/75 hover:text-emerald-200 transition-colors cursor-pointer"
            >
              {showCode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="text-center text-xs font-semibold text-rose-300 bg-rose-950/60 border border-rose-500/40 rounded-lg py-2 px-3"
            >
              {errorMsg}
            </div>
          )}

          {/* Mobile-friendly numeric keypad */}
          <div className="grid grid-cols-3 gap-2 pt-1">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
              <button
                key={digit}
                type="button"
                onClick={() => handleDigit(digit)}
                className="h-12 rounded-xl bg-[#0C2119] hover:bg-[#133227] active:scale-95 border border-[#1A3F32] text-lg font-mono font-bold text-emerald-100 transition-all cursor-pointer"
              >
                {digit}
              </button>
            ))}
            <button
              type="button"
              onClick={handleClear}
              className="h-12 rounded-xl bg-[#0A1A14] hover:bg-[#122D23] active:scale-95 border border-[#17362B] text-xs font-bold text-slate-300 transition-all cursor-pointer"
            >
              Effacer
            </button>
            <button
              type="button"
              onClick={() => handleDigit('0')}
              className="h-12 rounded-xl bg-[#0C2119] hover:bg-[#133227] active:scale-95 border border-[#1A3F32] text-lg font-mono font-bold text-emerald-100 transition-all cursor-pointer"
            >
              0
            </button>
            <button
              type="button"
              onClick={handleBackspace}
              aria-label="Supprimer le dernier chiffre"
              className="h-12 rounded-xl bg-[#0A1A14] hover:bg-[#122D23] active:scale-95 border border-[#17362B] flex items-center justify-center text-emerald-200 transition-all cursor-pointer"
            >
              <Delete className="w-5 h-5" />
            </button>
          </div>

          <button
            type="submit"
            className="w-full min-h-[48px] rounded-xl bg-gradient-to-r from-emerald-500 to-green-400 hover:from-emerald-400 hover:to-green-300 text-[#04110B] text-sm font-extrabold uppercase tracking-wider inline-flex items-center justify-center gap-2 shadow-[0_0_24px_rgba(16,185,129,0.4)] transition-all cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Entrer</span>
          </button>
        </form>
      </div>
    </div>
  );
}
