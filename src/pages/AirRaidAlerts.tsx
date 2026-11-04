import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Siren, MapPinned, Package } from 'lucide-react';
import { useAppData } from '../context/AppDataContext';
import { useToast } from '../context/ToastContext';
import { useAnalysisAction } from '../hooks/useAnalysisAction';
import { useLookups } from '../hooks/useLookups';
import { Card, CardHeader } from '../components/ui/Card';
import { EmptyState, PageHeader, Segmented, SimulationNotice, Toggle } from '../components/ui/Misc';
import { AlertStatusBadge, RouteStatusBadge, SeverityBadge } from '../components/ui/Badge';
import { SchematicMap } from '../components/alerts/SchematicMap';
import { cx, formatDateTime } from '../utils/format';
import type { AirAlert, AlertSeverity, AlertStatus } from '../types';

export default function AirRaidAlerts() {
  const { datasets, alertImpacts, routeAssessments, setAlertStatus, productAssessments } = useAppData();
  const { notify } = useToast();
  const run = useAnalysisAction();
  const lk = useLookups();
  const [params] = useSearchParams();

  const [status, setStatus] = useState<'ALL' | AlertStatus>('ALL');
  const [severity, setSeverity] = useState<'ALL' | AlertSeverity>('ALL');
  const [selectedId, setSelectedId] = useState<string | null>(params.get('alert') ?? datasets.alerts.find((a) => a.status === 'ACTIVE')?.id ?? null);

  useEffect(() => {
    const a = params.get('alert');
    if (a) setSelectedId(a);
  }, [params]);

  const alerts = useMemo(
    () => datasets.alerts.filter((a) => (status === 'ALL' || a.status === status) && (severity === 'ALL' || a.severity === severity)),
    [datasets.alerts, status, severity],
  );
  const active = datasets.alerts.filter((a) => a.status === 'ACTIVE').length;
  const selected = selectedId ? lk.alert.get(selectedId) : undefined;
  const selectedImpact = selected ? alertImpacts[selected.id] : undefined;

  const toggle = (a: AirAlert) => {
    const next: AlertStatus = a.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    setAlertStatus(a.id, next);
    const impact = alertImpacts[a.id];
    notify({
      tone: next === 'ACTIVE' ? 'warning' : 'info',
      title: `Simulated alert ${a.id} ${next === 'ACTIVE' ? 'activated' : 'deactivated'}`,
      message: impact?.routeIds.length ? `Affects route ${impact.routeIds.join(', ')}. Re-run the analysis to update recommendations.` : 'Re-run the analysis to update recommendations.',
      action: { label: 'Run AI analysis now', onClick: () => void run() },
    });
  };

  const dependentProducts = selectedImpact
    ? datasets.products.filter((p) => selectedImpact.supplierIds.includes(p.supplierId))
    : [];

  return (
    <div className="space-y-6">
      <PageHeader title="Air Raid Alerts" description={`${datasets.alerts.length} simulated alerts loaded from air_alerts.csv · ${active} active. Toggle an alert's status to see how the analysis responds to changing conditions.`} />

      <SimulationNotice>
        <b>Fictional alerts for demonstration purposes only.</b> This page is not connected to any real air raid monitoring service, and danger zones do not represent actual security information. Always follow official civil-defence alerts and instructions.
      </SimulationNotice>

      <div className="grid gap-6 xl:grid-cols-12">
        <Card className="xl:col-span-8">
          <CardHeader title="Schematic supply network" subtitle="Click a zone to inspect the alert. Positions are schematic and fictional." icon={<MapPinned className="h-4 w-4" />} />
          <div className="p-4">
            <SchematicMap selectedAlertId={selectedId} onSelectAlert={setSelectedId} />
          </div>
        </Card>

        <Card className="xl:col-span-4">
          <CardHeader title={selected ? `Alert ${selected.id}` : 'Alert details'} subtitle={selected?.location} icon={<Siren className="h-4 w-4" />} />
          {selected && selectedImpact ? (
            <div className="space-y-5 p-5">
              <div className="flex flex-wrap items-center gap-2">
                <AlertStatusBadge status={selected.status} />
                <SeverityBadge severity={selected.severity} />
              </div>
              <p className="text-sm text-slate-600">{selected.description}</p>
              <dl className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Start</dt>
                  <dd className="text-slate-800">{formatDateTime(selected.startTime)}</dd>
                </div>
                <div>
                  <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-400">End</dt>
                  <dd className="text-slate-800">{selected.status === 'ACTIVE' ? 'Ongoing' : formatDateTime(selected.endTime)}</dd>
                </div>
              </dl>
              <div>
                <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">Routes intersecting zone</p>
                {selectedImpact.routeIds.length === 0 ? (
                  <p className="text-sm text-slate-500">None</p>
                ) : (
                  <ul className="space-y-1.5">
                    {selectedImpact.routeIds.map((id) => (
                      <li key={id} className="flex items-center justify-between gap-2 text-sm">
                        <span className="text-slate-700">
                          <span className="font-mono font-semibold">{id}</span> · {lk.supplier.get(lk.route.get(id)?.supplierId ?? '')?.name}
                        </span>
                        <RouteStatusBadge status={routeAssessments[id]?.status ?? 'NORMAL'} />
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div>
                <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">Dependent products ({dependentProducts.length})</p>
                <div className="flex flex-wrap gap-1.5">
                  {dependentProducts.map((p) => (
                    <span key={p.id} className={cx('inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px]', productAssessments[p.id]?.stockLevel === 'UNDERSTOCKED' ? 'border-red-200 bg-red-50 text-red-700' : 'border-slate-200 text-slate-600')}>
                      <Package className="h-3 w-3" /> {p.name}
                    </span>
                  ))}
                </div>
              </div>
              <div className="flex items-center justify-between rounded-md border border-slate-200 px-3 py-2.5">
                <span className="text-sm font-medium text-slate-700">Simulated status: {selected.status === 'ACTIVE' ? 'Active' : 'Inactive'}</span>
                <Toggle checked={selected.status === 'ACTIVE'} onChange={() => toggle(selected)} label={`Toggle alert ${selected.id}`} />
              </div>
            </div>
          ) : (
            <EmptyState icon={<Siren className="h-5 w-5" />} title="No alert selected" message="Select an alert in the table or on the map." />
          )}
        </Card>
      </div>

      <Card>
        <CardHeader
          title="Simulated alerts"
          actions={
            <>
              <Segmented
                value={status}
                onChange={setStatus}
                options={[
                  { value: 'ALL', label: 'All' },
                  { value: 'ACTIVE', label: 'Active', count: active },
                  { value: 'INACTIVE', label: 'Inactive', count: datasets.alerts.length - active },
                ]}
              />
              <Segmented
                value={severity}
                onChange={setSeverity}
                options={[
                  { value: 'ALL', label: 'Any severity' },
                  { value: 'HIGH', label: 'High' },
                  { value: 'MEDIUM', label: 'Medium' },
                  { value: 'LOW', label: 'Low' },
                ]}
              />
            </>
          }
        />
        {alerts.length === 0 ? (
          <EmptyState icon={<Siren className="h-5 w-5" />} title="No alerts match these filters" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1000px] text-left text-sm [&_td]:whitespace-nowrap">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Alert ID</th>
                  <th className="min-w-[220px] px-4 py-2.5 font-semibold">Location</th>
                  <th className="px-4 py-2.5 font-semibold">Status</th>
                  <th className="px-4 py-2.5 font-semibold">Severity</th>
                  <th className="min-w-[160px] px-4 py-2.5 font-semibold">Affected supplier</th>
                  <th className="px-4 py-2.5 font-semibold">Affected route</th>
                  <th className="px-4 py-2.5 font-semibold">Start</th>
                  <th className="px-4 py-2.5 font-semibold">End</th>
                  <th className="px-4 py-2.5 font-semibold">Simulate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {alerts.map((a) => {
                  const impact = alertImpacts[a.id];
                  return (
                    <tr key={a.id} onClick={() => setSelectedId(a.id)} className={cx('cursor-pointer', a.id === selectedId ? 'bg-blue-50/50' : 'hover:bg-slate-50/70', a.status === 'ACTIVE' && 'shadow-[inset_3px_0_0_#dc2626]')}>
                      <td className="px-4 py-2.5 font-mono text-xs font-semibold text-slate-700">{a.id}</td>
                      <td className="!whitespace-normal px-4 py-2.5 text-slate-800">{a.location}</td>
                      <td className="px-4 py-2.5">
                        <AlertStatusBadge status={a.status} />
                      </td>
                      <td className="px-4 py-2.5">
                        <SeverityBadge severity={a.severity} />
                      </td>
                      <td className="!whitespace-normal px-4 py-2.5 text-slate-600">{impact?.supplierIds.map((id) => lk.supplier.get(id)?.name ?? id).join(', ') || '—'}</td>
                      <td className="px-4 py-2.5 font-mono text-xs text-slate-600">{impact?.routeIds.join(', ') || '—'}</td>
                      <td className="px-4 py-2.5 whitespace-nowrap text-slate-600">{formatDateTime(a.startTime)}</td>
                      <td className="px-4 py-2.5 whitespace-nowrap text-slate-600">{a.status === 'ACTIVE' ? <span className="font-medium text-red-700">Ongoing</span> : formatDateTime(a.endTime)}</td>
                      <td className="px-4 py-2.5" onClick={(e) => e.stopPropagation()}>
                        <Toggle checked={a.status === 'ACTIVE'} onChange={() => toggle(a)} label={`Toggle alert ${a.id}`} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
