import { FormLetter } from '../../types/bet261';

export function FormDots({ form, size = 'sm' }: { form: FormLetter[]; size?: 'xs' | 'sm' }) {
  if (!form || form.length === 0) {
    return <span className="text-[10px] text-slate-500">—</span>;
  }

  const sizeClass = size === 'xs' ? 'w-3.5 h-3.5 text-[8px]' : 'w-5 h-5 text-[10px]';

  return (
    <div className="inline-flex items-center gap-0.5 shrink-0" aria-label={`Forme: ${form.join('-')}`}>
      {form.slice(-5).map((letter, idx) => {
        const tone =
          letter === 'V'
            ? 'bg-emerald-500/90 text-slate-950'
            : letter === 'N'
              ? 'bg-slate-500/80 text-white'
              : 'bg-rose-500/90 text-white';
        const title = letter === 'V' ? 'Victoire' : letter === 'N' ? 'Nul' : 'Défaite';
        return (
          <span
            key={`${letter}-${idx}`}
            title={title}
            className={`${sizeClass} rounded-full ${tone} font-extrabold inline-flex items-center justify-center leading-none shrink-0`}
          >
            {letter}
          </span>
        );
      })}
    </div>
  );
}
