import type { ReactNode } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AlertOctagon, RefreshCw, ShieldCheck } from 'lucide-react';
import { AppDataProvider, useAppData } from './context/AppDataContext';
import { ToastProvider } from './context/ToastContext';
import { ConfirmProvider } from './context/ConfirmContext';
import { AppLayout } from './components/layout/AppLayout';
import { Button } from './components/ui/Button';
import { Spinner } from './components/ui/Misc';
import { APP_NAME, APP_SUBTITLE, DATASET_FILES } from './config';
import Dashboard from './pages/Dashboard';
import Recommendations from './pages/Recommendations';
import Inventory from './pages/Inventory';
import AirRaidAlerts from './pages/AirRaidAlerts';
import DeliveryRoutes from './pages/DeliveryRoutes';
import Settings from './pages/Settings';

function Splash({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas p-6">
      <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-md bg-navy-950 text-blue-400">
          <ShieldCheck className="h-6 w-6" />
        </div>
        <p className="text-lg font-semibold text-slate-900">{APP_NAME}</p>
        <p className="text-xs text-slate-500">{APP_SUBTITLE}</p>
        <div className="mt-6">{children}</div>
      </div>
    </div>
  );
}

function DataGate({ children }: { children: ReactNode }) {
  const { loadState, reloadDatasets, revertDataset, sources } = useAppData();
  const hasData = Object.keys(sources).length > 0;

  if (loadState.status === 'loading' && !hasData) {
    return (
      <Splash>
        <div className="flex items-center justify-center gap-2 text-sm text-slate-600">
          <Spinner className="text-blue-600" /> Loading CSV datasets…
        </div>
        <p className="mt-2 text-xs text-slate-400">{Object.values(DATASET_FILES).map((f) => f.fileName).join(' · ')}</p>
      </Splash>
    );
  }
  if (loadState.status === 'error') {
    return (
      <Splash>
        <div className="flex items-start gap-3 rounded-md border border-red-200 bg-red-50 p-3 text-left text-sm text-red-800">
          <AlertOctagon className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-semibold">Dataset could not be loaded</p>
            <p className="mt-1">{loadState.message}</p>
          </div>
        </div>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Button icon={<RefreshCw className="h-4 w-4" />} onClick={() => void reloadDatasets()}>
            Retry
          </Button>
          {loadState.dataset && (
            <Button variant="secondary" onClick={() => void revertDataset(loadState.dataset!)}>
              Use default {DATASET_FILES[loadState.dataset].fileName}
            </Button>
          )}
        </div>
      </Splash>
    );
  }
  return <>{children}</>;
}

export default function App() {
  return (
    <ToastProvider>
      <AppDataProvider>
        <ConfirmProvider>
          <DataGate>
            <Routes>
              <Route element={<AppLayout />}>
                <Route index element={<Dashboard />} />
                <Route path="recommendations" element={<Recommendations />} />
                <Route path="inventory" element={<Inventory />} />
                <Route path="alerts" element={<AirRaidAlerts />} />
                <Route path="routes" element={<DeliveryRoutes />} />
                <Route path="settings" element={<Settings />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Route>
            </Routes>
          </DataGate>
        </ConfirmProvider>
      </AppDataProvider>
    </ToastProvider>
  );
}
