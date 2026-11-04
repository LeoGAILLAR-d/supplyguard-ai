import { useEffect, useRef, useState } from 'react';
import { Database, FlaskConical, RefreshCw, RotateCcw, Store, Upload, Cpu, AlertTriangle, ChevronDown, FileText } from 'lucide-react';
import { useAppData } from '../context/AppDataContext';
import { useToast } from '../context/ToastContext';
import { useConfirm } from '../context/ConfirmContext';
import { Card, CardHeader } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Field, PageHeader, Select, inputCls } from '../components/ui/Misc';
import { analysisProvider } from '../services/providers';
import { DATASET_FILES, DATASET_SNAPSHOT_DATE } from '../config';
import { formatDate, formatDateTime, plural } from '../utils/format';
import type { AppSettings, DatasetKey } from '../types';

const DISCLAIMER =
  'This application is a demonstration prototype. All inventory, supplier, delivery and air raid alert information is simulated. No real orders, deliveries or safety decisions are executed.';

export default function Settings() {
  const { settings, updateSettings, sources, reloadDatasets, uploadDataset, revertDataset, resetDemo, loadState, referenceDate } = useAppData();
  const { notify } = useToast();
  const confirm = useConfirm();
  const [form, setForm] = useState<AppSettings>(settings);
  const [openWarnings, setOpenWarnings] = useState<DatasetKey | null>(null);
  const fileInputs = useRef<Partial<Record<DatasetKey, HTMLInputElement | null>>>({});

  useEffect(() => setForm(settings), [settings]);
  const dirty = form.storeName !== settings.storeName || form.storeLocation !== settings.storeLocation || form.managerName !== settings.managerName || (form.geminiApiKey ?? '') !== (settings.geminiApiKey ?? '');

  const save = () => {
    updateSettings({ storeName: form.storeName.trim() || settings.storeName, storeLocation: form.storeLocation.trim() || settings.storeLocation, managerName: form.managerName.trim(), geminiApiKey: form.geminiApiKey?.trim() || undefined });
    notify({ tone: 'success', title: 'Settings saved' });
  };

  const onUpload = async (key: DatasetKey, file: File | undefined) => {
    if (!file) return;
    const res = await uploadDataset(key, file);
    if (res.ok) {
      notify({
        tone: 'success',
        title: `${DATASET_FILES[key].label} replaced`,
        message: `${plural(res.rows, 'record')} loaded from ${file.name}${res.warnings ? `, ${plural(res.warnings, 'warning')}` : ''}. Statuses recalculated – run the AI analysis to regenerate recommendations.`,
      });
    } else {
      notify({ tone: 'error', title: 'Upload rejected', message: res.error });
    }
    const input = fileInputs.current[key];
    if (input) input.value = '';
  };

  const reload = async () => {
    await reloadDatasets();
    notify({ tone: 'info', title: 'Datasets reloaded', message: 'CSV files were read again. Local stock edits and alert changes are kept.' });
  };

  const reset = async () => {
    const ok = await confirm({
      title: 'Reset demo data?',
      message: 'This restores the original CSV datasets and clears all local changes: stock edits, alert toggles, uploaded files, route and recommendation decisions, and settings.',
      confirmLabel: 'Reset demo data',
      tone: 'danger',
    });
    if (!ok) return;
    await resetDemo();
    notify({ tone: 'success', title: 'Demo data reset', message: 'Original datasets restored and analysis re-run.' });
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Settings" description="Store profile, simulation status and data source management." />

      <div className="flex items-start gap-3 rounded-lg border border-amber-300 bg-amber-50 p-4">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
        <div>
          <p className="text-sm font-semibold text-amber-900">Disclaimer</p>
          <p className="mt-1 text-sm text-amber-900">{DISCLAIMER}</p>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader title="Store profile" icon={<Store className="h-4 w-4" />} subtitle="Fictional store used for the demonstration" />
          <div className="space-y-4 p-5">
            <Field label="Store name">
              <input className={inputCls} value={form.storeName} onChange={(e) => setForm({ ...form, storeName: e.target.value })} />
            </Field>
            <Field label="Store location">
              <input className={inputCls} value={form.storeLocation} onChange={(e) => setForm({ ...form, storeLocation: e.target.value })} />
            </Field>
            <Field label="Manager name">
              <input className={inputCls} value={form.managerName} onChange={(e) => setForm({ ...form, managerName: e.target.value })} placeholder="Store Manager" />
            </Field>
            <Field label="Gemini API key (optional)">
              <input className={inputCls} type="password" autoComplete="off" value={form.geminiApiKey ?? ''} onChange={(e) => setForm({ ...form, geminiApiKey: e.target.value })} placeholder="Leave empty to use only the local rule engine" />
            </Field>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" disabled={!dirty} onClick={() => setForm(settings)}>
                Cancel
              </Button>
              <Button disabled={!dirty} onClick={save}>
                Save changes
              </Button>
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader title="Simulation & analysis" icon={<FlaskConical className="h-4 w-4" />} />
          <dl className="divide-y divide-slate-100 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5">
              <dt className="text-slate-600">Simulation mode</dt>
              <dd>
                <Badge tone="amber" dot>
                  Enabled · locked
                </Badge>
              </dd>
            </div>
            <div className="flex flex-wrap items-start justify-between gap-2 px-5 py-3.5">
              <dt className="text-slate-600">Analysis provider</dt>
              <dd className="max-w-xs text-right">
                <span className="inline-flex items-center gap-1.5 font-medium text-slate-900">
                  <Cpu className="h-4 w-4 text-blue-600" /> {analysisProvider.name}
                </span>
                <span className="mt-0.5 block text-xs text-slate-500">{analysisProvider.description}</span>
              </dd>
            </div>
            <div className="flex flex-wrap items-start justify-between gap-2 px-5 py-3.5">
              <dt className="text-slate-600">LLM provider</dt>
              <dd className="max-w-xs text-right">
                <Badge tone="slate">Not configured</Badge>
                <span className="mt-1 block text-xs text-slate-500">Future integration point: src/services/providers (AnalysisProvider interface). No API key is used or required.</span>
              </dd>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
              <dt className="text-slate-600">
                Expiry reference date
                <span className="block text-xs text-slate-400">Currently {formatDate(referenceDate)}</span>
              </dt>
              <dd>
                <Select label="Expiry reference date" value={settings.referenceDateMode} onChange={(v) => updateSettings({ referenceDateMode: v as AppSettings['referenceDateMode'] })}>
                  <option value="dataset">Dataset snapshot ({formatDate(DATASET_SNAPSHOT_DATE)})</option>
                  <option value="today">Today’s date</option>
                </Select>
              </dd>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5">
              <dt className="text-slate-600">External services</dt>
              <dd className="text-xs text-slate-500">None – no backend, no live alert APIs, no authentication</dd>
            </div>
          </dl>
        </Card>
      </div>

      <Card>
        <CardHeader
          title="Data sources"
          subtitle="CSV files are loaded from /public/data at start-up. Uploaded replacements are stored in this browser only."
          icon={<Database className="h-4 w-4" />}
          actions={
            <Button variant="secondary" size="sm" icon={<RefreshCw className={`h-3.5 w-3.5 ${loadState.status === 'loading' ? 'animate-spin' : ''}`} />} onClick={() => void reload()}>
              Reload datasets
            </Button>
          }
        />
        <ul className="divide-y divide-slate-100">
          {(Object.keys(DATASET_FILES) as DatasetKey[]).map((key) => {
            const meta = sources[key];
            return (
              <li key={key} className="px-5 py-4">
                <div className="flex flex-wrap items-center gap-3">
                  <FileText className="h-5 w-5 text-slate-400" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-900">{DATASET_FILES[key].label}</p>
                    <p className="text-xs text-slate-500">
                      <span className="font-mono">{meta?.fileName ?? DATASET_FILES[key].fileName}</span> · {meta ? plural(meta.rowCount, 'record') : '—'} · loaded {formatDateTime(meta?.loadedAt)}
                    </p>
                  </div>
                  <Badge tone={meta?.origin === 'upload' ? 'blue' : 'slate'}>{meta?.origin === 'upload' ? 'Uploaded file' : 'Default dataset'}</Badge>
                  {meta && meta.warnings.length > 0 ? (
                    <button onClick={() => setOpenWarnings(openWarnings === key ? null : key)} className="inline-flex items-center gap-1 text-xs font-medium text-amber-700">
                      {plural(meta.warnings.length, 'warning')} <ChevronDown className="h-3 w-3" />
                    </button>
                  ) : (
                    <Badge tone="green">Valid</Badge>
                  )}
                  <input ref={(el) => void (fileInputs.current[key] = el)} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => void onUpload(key, e.target.files?.[0])} />
                  <Button size="sm" variant="secondary" icon={<Upload className="h-3.5 w-3.5" />} onClick={() => fileInputs.current[key]?.click()}>
                    Upload CSV
                  </Button>
                  {meta?.origin === 'upload' && (
                    <Button size="sm" variant="ghost" onClick={() => void revertDataset(key).then(() => notify({ tone: 'info', title: `Default ${DATASET_FILES[key].fileName} restored` }))}>
                      Use default
                    </Button>
                  )}
                </div>
                {openWarnings === key && meta && (
                  <ul className="mt-3 list-disc space-y-0.5 rounded-md bg-amber-50 py-2 pl-8 pr-3 text-xs text-amber-900">
                    {meta.warnings.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
        <p className="border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
          Uploaded files must use the same column headers as the default files. Rows with missing IDs are skipped and invalid values are replaced with safe defaults (listed as warnings).
        </p>
      </Card>

      <Card className="border-red-200">
        <CardHeader title="Reset demo data" subtitle="Restore the original datasets and clear every local change made during the demonstration." icon={<RotateCcw className="h-4 w-4" />} actions={<Button variant="danger" size="sm" onClick={() => void reset()}>Reset demo data</Button>} />
      </Card>
    </div>
  );
}
