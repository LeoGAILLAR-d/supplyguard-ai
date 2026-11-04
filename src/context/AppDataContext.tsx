import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { DATASET_FILES, DATASET_SNAPSHOT_DATE, DEFAULT_SETTINGS } from '../config';
import { usePersistentState } from '../hooks/usePersistentState';
import { crossValidate, DatasetError, fetchDatasetText, PARSERS } from '../services/csvService';
import { assessProducts } from '../services/inventoryAnalysis';
import { assessRoutes, assessSuppliers, computeAlertImpacts } from '../services/routeAnalysis';
import { buildViews, hasMoreAlternatives, viewKey } from '../services/recommendationService';
import { getAnalysisProvider } from '../services/providers';
import { clearAppStorage, loadJSON, removeKey, saveJSON } from '../utils/storage';
import { nowLocalIso } from '../utils/format';
import type {
  AlertImpact,
  AlertStatus,
  AnalysisResult,
  AppSettings,
  DatasetKey,
  DatasetMeta,
  Datasets,
  ProductAssessment,
  RecommendationDecision,
  RecommendationView,
  RouteAssessment,
  RouteDecision,
  SupplierImpact,
} from '../types';

export const ANALYSIS_STEPS = [
  'Loading inventory data...',
  'Checking simulated air raid alerts...',
  'Analyzing supplier dependencies...',
  'Evaluating delivery routes...',
  'Generating recommendations...',
];
const STEP_MS = 520;

interface UploadedDataset {
  fileName: string;
  text: string;
  uploadedAt: string;
}

interface AlertOverride {
  status: AlertStatus;
  startTime: string | null;
  endTime: string | null;
}

type LoadState = { status: 'loading' } | { status: 'error'; message: string; dataset?: DatasetKey } | { status: 'ready' };

interface AppDataValue {
  loadState: LoadState;
  datasets: Datasets;
  sources: Partial<Record<DatasetKey, DatasetMeta>>;
  settings: AppSettings;
  updateSettings: (patch: Partial<AppSettings>) => void;
  referenceDate: string;

  productAssessments: Record<string, ProductAssessment>;
  routeAssessments: Record<string, RouteAssessment>;
  supplierImpacts: Record<string, SupplierImpact>;
  alertImpacts: Record<string, AlertImpact>;

  analysis: AnalysisResult | null;
  analysisStale: boolean;
  analysisStep: number | null;
  runAnalysis: (opts?: { animated?: boolean }) => Promise<AnalysisResult | null>;

  stockOverrides: Record<string, number>;
  updateStock: (productId: string, quantity: number) => void;
  setAlertStatus: (alertId: string, status: AlertStatus) => void;
  routeDecisions: Record<string, RouteDecision>;
  decideRoute: (routeId: string, decision: RouteDecision | null) => void;

  views: { pending: RecommendationView[]; accepted: RecommendationView[]; rejected: RecommendationView[] };
  alternativesShown: Record<string, number>;
  decideRecommendation: (view: RecommendationView, status: 'ACCEPTED' | 'REJECTED', reason?: string) => number;
  undoDecision: (key: string) => void;
  requestAlternative: (recId: string) => boolean;

  reloadDatasets: () => Promise<void>;
  uploadDataset: (key: DatasetKey, file: File) => Promise<{ ok: true; rows: number; warnings: number } | { ok: false; error: string }>;
  revertDataset: (key: DatasetKey) => Promise<void>;
  resetDemo: () => Promise<void>;
}

const AppDataContext = createContext<AppDataValue | null>(null);
const EMPTY: Datasets = { products: [], suppliers: [], routes: [], alerts: [] };
const DATASET_KEYS = Object.keys(DATASET_FILES) as DatasetKey[];

function todayIso(): string {
  return nowLocalIso().slice(0, 10);
}

async function loadAll(): Promise<{ data: Datasets; sources: Record<DatasetKey, DatasetMeta> }> {
  const texts = await Promise.all(
    DATASET_KEYS.map(async (key) => {
      const upload = loadJSON<UploadedDataset | null>(`upload.${key}`, null);
      if (upload) return { key, text: upload.text, origin: 'upload' as const, fileName: upload.fileName, loadedAt: upload.uploadedAt };
      return { key, text: await fetchDatasetText(key), origin: 'default' as const, fileName: DATASET_FILES[key].fileName, loadedAt: new Date().toISOString() };
    }),
  );
  const parsed = Object.fromEntries(texts.map((t) => [t.key, PARSERS[t.key](t.text)])) as {
    [K in DatasetKey]: ReturnType<(typeof PARSERS)[K]>;
  };
  const data: Datasets = {
    products: parsed.inventory.records,
    suppliers: parsed.suppliers.records,
    routes: parsed.routes.records,
    alerts: parsed.alerts.records,
  };
  const cross = crossValidate(data);
  const sources = Object.fromEntries(
    texts.map((t) => [
      t.key,
      {
        key: t.key,
        label: DATASET_FILES[t.key].label,
        fileName: t.fileName,
        origin: t.origin,
        rowCount: parsed[t.key].records.length,
        warnings: [...parsed[t.key].warnings, ...(cross[t.key] ?? [])],
        loadedAt: t.loadedAt,
      } satisfies DatasetMeta,
    ]),
  ) as Record<DatasetKey, DatasetMeta>;
  return { data, sources };
}

export function AppDataProvider({ children }: { children: ReactNode }) {
  const [loadState, setLoadState] = useState<LoadState>({ status: 'loading' });
  const [base, setBase] = useState<Datasets>(EMPTY);
  const [sources, setSources] = useState<Partial<Record<DatasetKey, DatasetMeta>>>({});

  const [settings, setSettings] = usePersistentState<AppSettings>('settings', DEFAULT_SETTINGS);
  const [stockOverrides, setStockOverrides] = usePersistentState<Record<string, number>>('stockOverrides', {});
  const [alertOverrides, setAlertOverrides] = usePersistentState<Record<string, AlertOverride>>('alertOverrides', {});
  const [routeDecisions, setRouteDecisions] = usePersistentState<Record<string, RouteDecision>>('routeDecisions', {});
  const [decisions, setDecisions] = usePersistentState<Record<string, RecommendationDecision>>('recDecisions', {});
  const [alternativesShown, setAlternativesShown] = usePersistentState<Record<string, number>>('alternativesShown', {});
  const [analysis, setAnalysis] = usePersistentState<AnalysisResult | null>('analysis', null);
  const [analysisStale, setAnalysisStale] = usePersistentState<boolean>('analysisStale', false);
  const [analysisStep, setAnalysisStep] = useState<number | null>(null);
  const running = useRef(false);

  const referenceDate = settings.referenceDateMode === 'today' ? todayIso() : DATASET_SNAPSHOT_DATE;

  // ----- effective data (base CSV + manager's local edits) -----
  const datasets = useMemo<Datasets>(
    () => ({
      ...base,
      products: base.products.map((p) => (p.id in stockOverrides ? { ...p, currentStock: stockOverrides[p.id] } : p)),
      alerts: base.alerts.map((a) => (alertOverrides[a.id] ? { ...a, ...alertOverrides[a.id] } : a)),
    }),
    [base, stockOverrides, alertOverrides],
  );

  const productAssessments = useMemo(() => assessProducts(datasets.products, referenceDate), [datasets.products, referenceDate]);
  const routeAssessments = useMemo(() => assessRoutes(datasets.routes, datasets.alerts), [datasets.routes, datasets.alerts]);
  const supplierImpacts = useMemo(
    () => assessSuppliers(datasets.suppliers, datasets.routes, datasets.alerts, routeAssessments),
    [datasets.suppliers, datasets.routes, datasets.alerts, routeAssessments],
  );
  const alertImpacts = useMemo(() => computeAlertImpacts(datasets.alerts, datasets.routes, datasets.suppliers), [datasets]);

  // ----- analysis -----
  const latestInput = useRef({ datasets, referenceDate, geminiApiKey: settings.geminiApiKey });
  latestInput.current = { datasets, referenceDate, geminiApiKey: settings.geminiApiKey };

  const runAnalysis = useCallback(
    async ({ animated = true }: { animated?: boolean } = {}) => {
      if (running.current) return null;
      running.current = true;
      try {
        if (animated) {
          for (let i = 0; i < ANALYSIS_STEPS.length; i++) {
            setAnalysisStep(i);
            await new Promise((r) => window.setTimeout(r, STEP_MS));
          }
        }
        const { datasets: d, referenceDate: ref, geminiApiKey } = latestInput.current;
        const result = await getAnalysisProvider(geminiApiKey).analyze({ ...d, referenceDate: ref });
        setAnalysis(result);
        setAnalysisStale(false);
        return result;
      } finally {
        setAnalysisStep(null);
        running.current = false;
      }
    },
    [setAnalysis, setAnalysisStale],
  );

  // A silent re-run after the effective data has been committed.
  const [silentRunToken, setSilentRunToken] = useState(0);
  useEffect(() => {
    if (silentRunToken > 0) void runAnalysis({ animated: false });
  }, [silentRunToken, runAnalysis]);

  // ----- loading -----
  const load = useCallback(async () => {
    setLoadState({ status: 'loading' });
    try {
      const { data, sources: s } = await loadAll();
      setBase(data);
      setSources(s);
      setLoadState({ status: 'ready' });
      return true;
    } catch (e) {
      const err = e instanceof DatasetError ? e : null;
      setLoadState({ status: 'error', message: err?.message ?? (e instanceof Error ? e.message : 'Unknown error while loading datasets.'), dataset: err?.dataset });
      return false;
    }
  }, []);

  useEffect(() => {
    void load().then((ok) => {
      if (ok && !loadJSON<AnalysisResult | null>('analysis', null)) setSilentRunToken((t) => t + 1);
    });
  }, [load]);

  const reloadDatasets = useCallback(async () => {
    if (await load()) setAnalysisStale(true);
  }, [load, setAnalysisStale]);

  const uploadDataset = useCallback<AppDataValue['uploadDataset']>(
    async (key, file) => {
      let text: string;
      try {
        text = await file.text();
      } catch {
        return { ok: false, error: 'The file could not be read.' };
      }
      try {
        const parsed = PARSERS[key](text);
        saveJSON(`upload.${key}`, { fileName: file.name, text, uploadedAt: new Date().toISOString() } satisfies UploadedDataset);
        if (key === 'inventory') setStockOverrides({});
        if (key === 'alerts') setAlertOverrides({});
        if (key === 'routes') setRouteDecisions({});
        await load();
        setAnalysisStale(true);
        return { ok: true, rows: parsed.records.length, warnings: parsed.warnings.length };
      } catch (e) {
        return { ok: false, error: e instanceof Error ? e.message : 'Invalid CSV file.' };
      }
    },
    [load, setAnalysisStale, setStockOverrides, setAlertOverrides, setRouteDecisions],
  );

  const revertDataset = useCallback(
    async (key: DatasetKey) => {
      removeKey(`upload.${key}`);
      if (key === 'inventory') setStockOverrides({});
      if (key === 'alerts') setAlertOverrides({});
      await load();
      setAnalysisStale(true);
    },
    [load, setAnalysisStale, setStockOverrides, setAlertOverrides],
  );

  const resetDemo = useCallback(async () => {
    clearAppStorage();
    setSettings(DEFAULT_SETTINGS);
    setStockOverrides({});
    setAlertOverrides({});
    setRouteDecisions({});
    setDecisions({});
    setAlternativesShown({});
    setAnalysis(null);
    setAnalysisStale(false);
    if (await load()) setSilentRunToken((t) => t + 1);
  }, [load, setSettings, setStockOverrides, setAlertOverrides, setRouteDecisions, setDecisions, setAlternativesShown, setAnalysis, setAnalysisStale]);

  // ----- edits -----
  const updateStock = useCallback(
    (productId: string, quantity: number) => {
      const original = base.products.find((p) => p.id === productId)?.currentStock;
      setStockOverrides((o) => {
        const next = { ...o };
        if (quantity === original) delete next[productId];
        else next[productId] = quantity;
        return next;
      });
      // Inventory edits refresh recommendations immediately.
      setSilentRunToken((t) => t + 1);
    },
    [base.products, setStockOverrides],
  );

  const setAlertStatus = useCallback(
    (alertId: string, status: AlertStatus) => {
      const current = datasets.alerts.find((a) => a.id === alertId);
      if (!current) return;
      const now = nowLocalIso();
      setAlertOverrides((o) => ({
        ...o,
        [alertId]: status === 'ACTIVE' ? { status, startTime: now, endTime: null } : { status, startTime: current.startTime, endTime: now },
      }));
      setAnalysisStale(true);
    },
    [datasets.alerts, setAlertOverrides, setAnalysisStale],
  );

  const decideRoute = useCallback(
    (routeId: string, decision: RouteDecision | null) =>
      setRouteDecisions((d) => {
        const next = { ...d };
        if (decision) next[routeId] = decision;
        else delete next[routeId];
        return next;
      }),
    [setRouteDecisions],
  );

  const updateSettings = useCallback(
    (patch: Partial<AppSettings>) => {
      setSettings((s) => ({ ...s, ...patch }));
      if (patch.referenceDateMode && patch.referenceDateMode !== settings.referenceDateMode) setAnalysisStale(true);
    },
    [setSettings, setAnalysisStale, settings.referenceDateMode],
  );

  // ----- recommendations -----
  const views = useMemo(() => buildViews(analysis, decisions, alternativesShown), [analysis, decisions, alternativesShown]);

  /** Returns how many sibling options were automatically superseded. */
  const decideRecommendation = useCallback<AppDataValue['decideRecommendation']>(
    (view, status, reason) => {
      const now = new Date().toISOString();
      const entries: Record<string, RecommendationDecision> = {
        [view.key]: { key: view.key, status, reason: reason?.trim() || undefined, decidedAt: now, snapshot: { recommendation: view.recommendation, optionIndex: view.optionIndex } },
      };
      if (status === 'ACCEPTED') {
        views.pending
          .filter((v) => v.recommendation.id === view.recommendation.id && v.key !== view.key)
          .forEach((v) => {
            entries[v.key] = {
              key: v.key,
              status: 'REJECTED',
              reason: 'Superseded – another option for this issue was accepted.',
              decidedAt: now,
              snapshot: { recommendation: v.recommendation, optionIndex: v.optionIndex },
            };
          });
      }
      setDecisions((d) => ({ ...d, ...entries }));
      return Object.keys(entries).length - 1;
    },
    [views.pending, setDecisions],
  );

  const undoDecision = useCallback(
    (key: string) =>
      setDecisions((d) => {
        const next = { ...d };
        delete next[key];
        return next;
      }),
    [setDecisions],
  );

  const requestAlternative = useCallback(
    (recId: string) => {
      const rec = analysis?.recommendations.find((r) => r.id === recId);
      if (!rec || !hasMoreAlternatives(rec, alternativesShown)) return false;
      setAlternativesShown((a) => ({ ...a, [recId]: (a[recId] ?? 0) + 1 }));
      return true;
    },
    [analysis, alternativesShown, setAlternativesShown],
  );

  const value: AppDataValue = {
    loadState,
    datasets,
    sources,
    settings,
    updateSettings,
    referenceDate,
    productAssessments,
    routeAssessments,
    supplierImpacts,
    alertImpacts,
    analysis,
    analysisStale,
    analysisStep,
    runAnalysis,
    stockOverrides,
    updateStock,
    setAlertStatus,
    routeDecisions,
    decideRoute,
    views,
    alternativesShown,
    decideRecommendation,
    undoDecision,
    requestAlternative,
    reloadDatasets,
    uploadDataset,
    revertDataset,
    resetDemo,
  };

  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>;
}

export function useAppData(): AppDataValue {
  const ctx = useContext(AppDataContext);
  if (!ctx) throw new Error('useAppData must be used within AppDataProvider');
  return ctx;
}

export { viewKey };
