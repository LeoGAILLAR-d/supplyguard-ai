import { RefreshCw } from 'lucide-react';
import { useAppData } from '../../context/AppDataContext';
import { useAnalysisAction } from '../../hooks/useAnalysisAction';
import { Button } from '../ui/Button';

/** Shown on every page while the data has changed since the last analysis run. */
export function StaleBanner() {
  const { analysisStale, analysisStep } = useAppData();
  const run = useAnalysisAction();
  if (!analysisStale) return null;
  return (
    <div className="flex flex-wrap items-center gap-3 border-b border-blue-200 bg-blue-50 px-4 py-2.5 text-sm text-blue-900 sm:px-6">
      <RefreshCw className="h-4 w-4 shrink-0 text-blue-600" />
      <span className="flex-1">Simulated conditions or data have changed since the last analysis. Re-run the AI analysis to update recommendations.</span>
      <Button size="sm" onClick={() => run()} disabled={analysisStep !== null}>
        Run AI Analysis
      </Button>
    </div>
  );
}
