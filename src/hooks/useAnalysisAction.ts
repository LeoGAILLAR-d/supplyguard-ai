import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppData } from '../context/AppDataContext';
import { useToast } from '../context/ToastContext';
import { plural } from '../utils/format';

/** Runs the animated analysis sequence and reports the outcome in a toast. */
export function useAnalysisAction() {
  const { runAnalysis } = useAppData();
  const { notify } = useToast();
  const navigate = useNavigate();

  return useCallback(
    async (opts: { goToRecommendations?: boolean } = {}) => {
      const result = await runAnalysis({ animated: true });
      if (!result) return;
      if (result.noActionRequired) {
        notify({ tone: 'success', title: 'Analysis complete', message: 'No immediate action is required.' });
        return;
      }
      const { CRITICAL, HIGH } = result.summary.byPriority;
      notify({
        tone: CRITICAL ? 'warning' : 'success',
        title: 'Analysis complete',
        message: `${plural(result.recommendations.length, 'recommendation')} generated (${CRITICAL} critical, ${HIGH} high).`,
        action: opts.goToRecommendations === false ? undefined : { label: 'Review recommendations', onClick: () => navigate('/recommendations') },
      });
    },
    [runAnalysis, notify, navigate],
  );
}
