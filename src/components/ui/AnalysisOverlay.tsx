import { Check, Cpu } from 'lucide-react';
import { ANALYSIS_STEPS, useAppData } from '../../context/AppDataContext';
import { cx } from '../../utils/format';
import { Spinner } from './Misc';

export function AnalysisOverlay() {
  const { analysisStep } = useAppData();
  if (analysisStep === null) return null;
  const progress = ((analysisStep + 1) / ANALYSIS_STEPS.length) * 100;
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-900/55 p-4" role="alertdialog" aria-live="assertive" aria-label="Running simulated AI analysis">
      <div className="w-full max-w-md rounded-lg bg-white shadow-2xl">
        <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-md bg-blue-600 text-white">
            <Cpu className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-900">Running AI analysis</p>
            <p className="text-xs text-slate-500">Simulated, rule-based engine · local data only</p>
          </div>
        </div>
        <ol className="space-y-2.5 px-5 py-4">
          {ANALYSIS_STEPS.map((label, i) => {
            const done = i < analysisStep;
            const current = i === analysisStep;
            return (
              <li key={label} className="flex items-center gap-3 text-sm">
                <span
                  className={cx(
                    'flex h-5 w-5 items-center justify-center rounded-full border',
                    done && 'border-emerald-500 bg-emerald-500 text-white',
                    current && 'border-blue-500 text-blue-600',
                    !done && !current && 'border-slate-200 text-slate-300',
                  )}
                >
                  {done ? <Check className="h-3 w-3" /> : current ? <Spinner className="h-3 w-3" /> : null}
                </span>
                <span className={cx(done ? 'text-slate-500' : current ? 'font-medium text-slate-900' : 'text-slate-400')}>{label}</span>
              </li>
            );
          })}
        </ol>
        <div className="px-5 pb-5">
          <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
            <div className="h-full rounded-full bg-blue-600 transition-[width] duration-500" style={{ width: `${progress}%` }} />
          </div>
        </div>
      </div>
    </div>
  );
}
