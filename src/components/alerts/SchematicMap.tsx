import { useAppData } from '../../context/AppDataContext';
import type { RouteStatus } from '../../types';
import { cx } from '../../utils/format';

const ROUTE_COLOR: Record<RouteStatus, string> = {
  NORMAL: '#10b981',
  AT_RISK: '#f97316',
  BLOCKED: '#dc2626',
  ALTERNATIVE_AVAILABLE: '#2563eb',
};
const ZONE_COLOR = { HIGH: '#dc2626', MEDIUM: '#f97316', LOW: '#eab308' } as const;
const STORE = { x: 430, y: 360 };

interface Props {
  selectedRouteId?: string | null;
  selectedAlertId?: string | null;
  onSelectRoute?: (id: string) => void;
  onSelectAlert?: (id: string) => void;
  showInactive?: boolean;
  className?: string;
}

/**
 * Schematic, non-geographic representation of the store's supply network.
 * Coordinates come from the CSV files (map_x/map_y, waypoints, zone_x/zone_y) – they are not real positions.
 */
export function SchematicMap({ selectedRouteId, selectedAlertId, onSelectRoute, onSelectAlert, showInactive = true, className }: Props) {
  const { datasets, routeAssessments, settings } = useAppData();
  const routes = [...datasets.routes].sort((a, b) => (a.id === selectedRouteId ? 1 : b.id === selectedRouteId ? -1 : 0));

  return (
    <div className={cx('relative overflow-hidden rounded-md border border-slate-200 bg-[#f8fafc]', className)}>
      <div className="bg-slate-900 px-3 py-1.5 text-center text-[10px] font-bold uppercase tracking-[0.12em] text-amber-300 sm:text-[11px]">
        Simulated geographical data – not for real-world navigation
      </div>
      <svg viewBox="0 10 1000 690" className="block h-auto w-full" role="img" aria-label="Schematic map of simulated supplier locations, delivery routes and alert zones">
        <defs>
          <pattern id="grid" width="50" height="50" patternUnits="userSpaceOnUse">
            <path d="M 50 0 L 0 0 0 50" fill="none" stroke="#e2e8f0" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width="1000" height="700" fill="url(#grid)" />
        {/* schematic city area and river */}
        <ellipse cx="520" cy="370" rx="300" ry="230" fill="#eef2f7" stroke="#cbd5e1" strokeDasharray="6 6" />
        <text x="275" y="485" fontSize="13" fill="#94a3b8" fontWeight="600" letterSpacing="1">KYIV (SCHEMATIC)</text>
        <path d="M 585 0 C 600 120, 560 210, 610 300 S 690 470, 640 560 S 660 680, 670 700" fill="none" stroke="#bfdbfe" strokeWidth="26" strokeLinecap="round" />
        <text x="655" y="640" fontSize="12" fill="#60a5fa" fontStyle="italic">Dnipro river (schematic)</text>

        {/* alert zones */}
        {datasets.alerts.map((a) => {
          const active = a.status === 'ACTIVE';
          if (!active && !showInactive) return null;
          const sel = a.id === selectedAlertId;
          return (
            <g key={a.id} className={onSelectAlert ? 'cursor-pointer' : undefined} onClick={() => onSelectAlert?.(a.id)}>
              <circle
                cx={a.zoneX}
                cy={a.zoneY}
                r={a.zoneRadius}
                fill={active ? ZONE_COLOR[a.severity] : 'none'}
                fillOpacity={active ? 0.14 : 0}
                stroke={active ? ZONE_COLOR[a.severity] : '#94a3b8'}
                strokeWidth={sel ? 3.5 : 2}
                strokeDasharray={active ? undefined : '5 5'}
              />
              {active && <circle cx={a.zoneX} cy={a.zoneY} r={a.zoneRadius * 0.45} fill={ZONE_COLOR[a.severity]} fillOpacity={0.12} />}
              <text x={a.zoneX} y={a.zoneY - a.zoneRadius - 8} textAnchor="middle" fontSize="13" fontWeight="700" fill={active ? ZONE_COLOR[a.severity] : '#94a3b8'}>
                {a.id} · {active ? a.severity : 'inactive'}
              </text>
            </g>
          );
        })}

        {/* routes */}
        {routes.map((r) => {
          if (r.waypoints.length < 2) return null;
          const status = routeAssessments[r.id]?.status ?? 'NORMAL';
          const sel = r.id === selectedRouteId;
          const dim = !!selectedRouteId && !sel;
          const pts = r.waypoints.map((p) => `${p.x},${p.y}`).join(' ');
          const mid = r.waypoints[Math.floor((r.waypoints.length - 1) / 2)];
          const dash = status === 'BLOCKED' ? '10 7' : r.isAlternative ? '3 6' : undefined;
          return (
            <g key={r.id} opacity={dim ? 0.3 : 1} className={onSelectRoute ? 'cursor-pointer' : undefined} onClick={() => onSelectRoute?.(r.id)}>
              <polyline points={pts} fill="none" stroke="transparent" strokeWidth="18" />
              <polyline points={pts} fill="none" stroke="#fff" strokeWidth={sel ? 9 : 7} strokeLinejoin="round" strokeLinecap="round" />
              <polyline points={pts} fill="none" stroke={r.isAlternative && status === 'NORMAL' ? '#94a3b8' : ROUTE_COLOR[status]} strokeWidth={sel ? 5.5 : 3.5} strokeDasharray={dash} strokeLinejoin="round" strokeLinecap="round" />
              <g transform={`translate(${mid.x + 8}, ${mid.y - 8})`}>
                <rect x="-2" y="-13" width={r.id.length * 9 + 9} height="19" rx="3" fill="#fff" stroke="#cbd5e1" />
                <text x="2.5" y="1.5" fontSize="12.5" fontWeight="700" fill="#334155">{r.id}</text>
              </g>
            </g>
          );
        })}

        {/* suppliers */}
        {datasets.suppliers.map((s) => (
          <g key={s.id}>
            <rect x={s.mapX - 9} y={s.mapY - 9} width="18" height="18" rx="3" fill="#1e293b" stroke="#fff" strokeWidth="2" />
            <text x={s.mapX} y={s.mapY + 4} textAnchor="middle" fontSize="9" fontWeight="700" fill="#fff">
              {s.id.replace('SUP-', '')}
            </text>
            <text x={s.mapX + (s.mapX > 800 ? -14 : 14)} y={s.mapY + 4} textAnchor={s.mapX > 800 ? 'end' : 'start'} fontSize="14" fontWeight="600" fill="#334155" paintOrder="stroke" stroke="#f8fafc" strokeWidth="4">
              {s.name}
            </text>
          </g>
        ))}

        {/* store */}
        <g>
          <circle cx={STORE.x} cy={STORE.y} r="17" fill="#2563eb" stroke="#fff" strokeWidth="3" />
          <path d={`M ${STORE.x - 7} ${STORE.y + 1} L ${STORE.x} ${STORE.y - 7} L ${STORE.x + 7} ${STORE.y + 1} L ${STORE.x + 7} ${STORE.y + 7} L ${STORE.x - 7} ${STORE.y + 7} Z`} fill="#fff" />
          <text x={STORE.x - 24} y={STORE.y + 36} fontSize="13" fontWeight="700" fill="#1e3a8a" paintOrder="stroke" stroke="#f8fafc" strokeWidth="4">
            {settings.storeName}
          </text>
        </g>
      </svg>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-slate-200 bg-white px-3 py-2 text-[11px] text-slate-600">
        <Legend color="#2563eb" label="Store (fictional)" shape="dot" />
        <Legend color="#1e293b" label="Supplier (fictional)" shape="square" />
        <Legend color={ROUTE_COLOR.NORMAL} label="Normal" />
        <Legend color={ROUTE_COLOR.AT_RISK} label="At risk" />
        <Legend color={ROUTE_COLOR.BLOCKED} label="Blocked" dashed />
        <Legend color={ROUTE_COLOR.ALTERNATIVE_AVAILABLE} label="Alternative available" dotted />
        <Legend color="#dc2626" label="Simulated danger zone" shape="zone" />
      </div>
    </div>
  );
}

function Legend({ color, label, shape = 'line', dashed, dotted }: { color: string; label: string; shape?: 'line' | 'dot' | 'square' | 'zone'; dashed?: boolean; dotted?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <svg width="20" height="10" aria-hidden>
        {shape === 'line' && <line x1="1" y1="5" x2="19" y2="5" stroke={color} strokeWidth="3" strokeDasharray={dashed ? '5 3' : dotted ? '2 3' : undefined} />}
        {shape === 'dot' && <circle cx="10" cy="5" r="4.5" fill={color} />}
        {shape === 'square' && <rect x="5.5" y="0.5" width="9" height="9" rx="1.5" fill={color} />}
        {shape === 'zone' && <circle cx="10" cy="5" r="4.5" fill={color} fillOpacity="0.2" stroke={color} />}
      </svg>
      {label}
    </span>
  );
}
