import { Keyboard, Clock } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';

interface ClockTimePickerModalProps {
  isOpen: boolean;
  initialHour: string;
  initialMinute: string;
  onConfirm: (hour: string, minute: string) => void;
  onCancel: () => void;
}

type PickerMode = 'hour' | 'minute';

const OUTER_HOURS = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const INNER_HOURS = [0, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23];
const MINUTE_LABELS = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];

const DIAL_SIZE = 256;
const CENTER = DIAL_SIZE / 2;
const OUTER_RADIUS = 102;
const INNER_RADIUS = 68;

function clampInt(raw: string, min: number, max: number, fallback: number): number {
  const n = Number.parseInt(raw, 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function getCoords(angleDeg: number, radius: number): { x: number; y: number } {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: CENTER + radius * Math.cos(rad),
    y: CENTER + radius * Math.sin(rad),
  };
}

export function ClockTimePickerModal({
  isOpen,
  initialHour,
  initialMinute,
  onConfirm,
  onCancel,
}: ClockTimePickerModalProps) {
  const [mode, setMode] = useState<PickerMode>('hour');
  const [isKeyboardMode, setIsKeyboardMode] = useState<boolean>(false);
  const [hour, setHour] = useState<number>(() => clampInt(initialHour, 0, 23, new Date().getHours()));
  const [minute, setMinute] = useState<number>(() =>
    clampInt(initialMinute, 0, 59, new Date().getMinutes())
  );
  const [kbHour, setKbHour] = useState<string>(pad2(hour));
  const [kbMinute, setKbMinute] = useState<string>(pad2(minute));
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const dialRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const now = new Date();
    const h = clampInt(initialHour, 0, 23, now.getHours());
    const m = clampInt(initialMinute, 0, 59, now.getMinutes());
    setHour(h);
    setMinute(m);
    setKbHour(pad2(h));
    setKbMinute(pad2(m));
    setMode('hour');
    setIsKeyboardMode(false);
    setIsDragging(false);
  }, [isOpen, initialHour, initialMinute]);

  const updateFromPointer = useCallback(
    (clientX: number, clientY: number) => {
      const el = dialRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = clientX - cx;
      const dy = clientY - cy;
      const dist = Math.hypot(dx, dy);

      let angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
      if (angleDeg < 0) angleDeg += 360;

      if (mode === 'hour') {
        const index = Math.round(angleDeg / 30) % 12;
        // Scale threshold proportionally to rendered dial radius
        const innerThreshold = (rect.width / 2) * 0.66;
        const isInner = dist < innerThreshold;
        const nextHour = isInner ? INNER_HOURS[index] : OUTER_HOURS[index];
        setHour(nextHour);
        setKbHour(pad2(nextHour));
      } else {
        const nextMin = Math.round(angleDeg / 6) % 60;
        setMinute(nextMin);
        setKbMinute(pad2(nextMin));
      }
    },
    [mode]
  );

  if (!isOpen) return null;

  const isInnerHourSelected = hour === 0 || hour >= 13;
  const handAngle = mode === 'hour' ? (hour % 12) * 30 : minute * 6;
  const handRadius =
    mode === 'hour' ? (isInnerHourSelected ? INNER_RADIUS : OUTER_RADIUS) : OUTER_RADIUS;
  const handEnd = getCoords(handAngle, handRadius);
  const isOddMinute = mode === 'minute' && minute % 5 !== 0;

  const handleConfirm = () => {
    if (isKeyboardMode) {
      const h = clampInt(kbHour, 0, 23, hour);
      const m = clampInt(kbMinute, 0, 59, minute);
      onConfirm(pad2(h), pad2(m));
    } else {
      onConfirm(pad2(hour), pad2(minute));
    }
  };

  const handleResetNow = () => {
    const now = new Date();
    const h = now.getHours();
    const m = now.getMinutes();
    setHour(h);
    setMinute(m);
    setKbHour(pad2(h));
    setKbMinute(pad2(m));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Sélecteur d'heure 24h"
      onClick={onCancel}
    >
      <div
        className="w-full max-w-[312px] rounded-xl overflow-hidden bg-white text-slate-900 shadow-2xl select-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Teal Header matching Android 24h picker */}
        <div className="bg-[#00897B] px-6 py-4 flex items-center justify-center font-sans">
          <button
            type="button"
            onClick={() => {
              setIsKeyboardMode(false);
              setMode('hour');
            }}
            className={`text-5xl font-light tracking-tight tabular-nums cursor-pointer transition-opacity ${
              !isKeyboardMode && mode === 'hour' ? 'text-white' : 'text-white/55 hover:text-white/80'
            }`}
            aria-label="Choisir l'heure"
          >
            {pad2(isKeyboardMode ? clampInt(kbHour, 0, 23, hour) : hour)}
          </button>
          <span className="text-5xl font-light text-white/75 mx-0.5">:</span>
          <button
            type="button"
            onClick={() => {
              setIsKeyboardMode(false);
              setMode('minute');
            }}
            className={`text-5xl font-light tracking-tight tabular-nums cursor-pointer transition-opacity ${
              !isKeyboardMode && mode === 'minute' ? 'text-white' : 'text-white/55 hover:text-white/80'
            }`}
            aria-label="Choisir les minutes"
          >
            {pad2(isKeyboardMode ? clampInt(kbMinute, 0, 59, minute) : minute)}
          </button>
        </div>

        {/* Dial or Keyboard Body */}
        {isKeyboardMode ? (
          <div className="px-6 py-8 space-y-4">
            <div className="text-xs font-semibold text-slate-600 text-center">
              Saisie manuelle (24h)
            </div>
            <div className="flex items-center justify-center gap-3">
              <div className="w-20">
                <label className="block text-[10px] font-semibold text-slate-500 text-center mb-1">
                  Heure
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={2}
                  value={kbHour}
                  onChange={(e) => setKbHour(e.target.value.replace(/\D/g, '').slice(0, 2))}
                  className="w-full h-12 rounded-lg border border-slate-300 text-center font-mono text-2xl font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#00897B]"
                />
              </div>
              <span className="text-2xl font-bold text-slate-500 pt-4">:</span>
              <div className="w-20">
                <label className="block text-[10px] font-semibold text-slate-500 text-center mb-1">
                  Minute
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={2}
                  value={kbMinute}
                  onChange={(e) => setKbMinute(e.target.value.replace(/\D/g, '').slice(0, 2))}
                  className="w-full h-12 rounded-lg border border-slate-300 text-center font-mono text-2xl font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#00897B]"
                />
              </div>
            </div>
          </div>
        ) : (
          <div className="px-6 pt-6 pb-3 flex items-center justify-center">
            <div
              ref={dialRef}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                setIsDragging(true);
                updateFromPointer(e.clientX, e.clientY);
              }}
              onPointerMove={(e) => {
                if (!isDragging) return;
                updateFromPointer(e.clientX, e.clientY);
              }}
              onPointerUp={(e) => {
                if (!isDragging) return;
                setIsDragging(false);
                if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                  e.currentTarget.releasePointerCapture(e.pointerId);
                }
                if (mode === 'hour') {
                  setMode('minute');
                }
              }}
              style={{ width: DIAL_SIZE, height: DIAL_SIZE, touchAction: 'none' }}
              className="relative rounded-full bg-[#EEEEEE] cursor-pointer"
            >
              {/* Hand + center pivot + selector dot */}
              <svg
                width={DIAL_SIZE}
                height={DIAL_SIZE}
                viewBox={`0 0 ${DIAL_SIZE} ${DIAL_SIZE}`}
                className="absolute inset-0 pointer-events-none"
              >
                <line
                  x1={CENTER}
                  y1={CENTER}
                  x2={handEnd.x}
                  y2={handEnd.y}
                  stroke="#00897B"
                  strokeWidth={2}
                />
                <circle cx={CENTER} cy={CENTER} r={4} fill="#00897B" />
                <circle cx={handEnd.x} cy={handEnd.y} r={19} fill="#00897B" />
                {isOddMinute && <circle cx={handEnd.x} cy={handEnd.y} r={3} fill="#FFFFFF" />}
              </svg>

              {mode === 'hour' ? (
                <>
                  {/* Outer Ring: 12, 1..11 */}
                  {OUTER_HOURS.map((h, i) => {
                    const pos = getCoords(i * 30, OUTER_RADIUS);
                    const isSelected = hour === h;
                    return (
                      <span
                        key={h}
                        style={{ left: pos.x, top: pos.y }}
                        className={`absolute -translate-x-1/2 -translate-y-1/2 text-[15px] font-medium pointer-events-none ${
                          isSelected ? 'text-white font-semibold' : 'text-slate-900'
                        }`}
                      >
                        {h}
                      </span>
                    );
                  })}
                  {/* Inner Ring: 00, 13..23 */}
                  {INNER_HOURS.map((h, i) => {
                    const pos = getCoords(i * 30, INNER_RADIUS);
                    const isSelected = hour === h;
                    return (
                      <span
                        key={h}
                        style={{ left: pos.x, top: pos.y }}
                        className={`absolute -translate-x-1/2 -translate-y-1/2 text-[12px] font-medium pointer-events-none ${
                          isSelected ? 'text-white font-semibold' : 'text-slate-500'
                        }`}
                      >
                        {pad2(h)}
                      </span>
                    );
                  })}
                </>
              ) : (
                <>
                  {/* Minute Ring: 00, 05..55 */}
                  {MINUTE_LABELS.map((m, i) => {
                    const pos = getCoords(i * 30, OUTER_RADIUS);
                    const isSelected = minute === m;
                    return (
                      <span
                        key={m}
                        style={{ left: pos.x, top: pos.y }}
                        className={`absolute -translate-x-1/2 -translate-y-1/2 text-[15px] font-medium pointer-events-none ${
                          isSelected ? 'text-white font-semibold' : 'text-slate-900'
                        }`}
                      >
                        {pad2(m)}
                      </span>
                    );
                  })}
                </>
              )}
            </div>
          </div>
        )}

        {/* Footer matching screenshot: keyboard toggle | Effacer | Annuler | Définir */}
        <div className="px-3 pb-3 pt-2 flex items-center justify-between gap-1.5">
          <button
            type="button"
            onClick={() => {
              if (isKeyboardMode) {
                setHour(clampInt(kbHour, 0, 23, hour));
                setMinute(clampInt(kbMinute, 0, 59, minute));
                setIsKeyboardMode(false);
              } else {
                setKbHour(pad2(hour));
                setKbMinute(pad2(minute));
                setIsKeyboardMode(true);
              }
            }}
            className="w-9 h-9 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer shrink-0"
            aria-label={isKeyboardMode ? "Afficher l'horloge" : 'Saisie clavier'}
          >
            {isKeyboardMode ? <Clock className="w-5 h-5" /> : <Keyboard className="w-5 h-5" />}
          </button>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleResetNow}
              className="px-3 h-9 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-900 text-xs font-semibold cursor-pointer"
            >
              Effacer
            </button>
            <button
              type="button"
              onClick={onCancel}
              className="px-3 h-9 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-900 text-xs font-semibold cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              className="px-3.5 h-9 rounded-full bg-[#3B82F6] hover:bg-[#2563EB] text-white text-xs font-semibold cursor-pointer"
            >
              Définir
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
