/**
 * Data loading layer: fetches the CSV datasets, parses them with PapaParse and converts
 * rows into typed objects. Invalid values are replaced with safe defaults and reported
 * as warnings; rows without an id are skipped.
 */
import Papa from 'papaparse';
import { DATASET_FILES } from '../config';
import type { AirAlert, AlertSeverity, AlertStatus, DatasetKey, DeliveryRoute, MapPoint, Product, Supplier } from '../types';

type Row = Record<string, string | undefined>;

export interface ParseResult<T> {
  records: T[];
  warnings: string[];
}

export class DatasetError extends Error {
  constructor(public dataset: DatasetKey, message: string) {
    super(message);
  }
}

const REQUIRED_COLUMNS: Record<DatasetKey, string[]> = {
  inventory: ['product_id', 'product_name', 'current_stock', 'minimum_stock', 'maximum_stock', 'supplier_id'],
  suppliers: ['supplier_id', 'supplier_name', 'supplied_product_ids'],
  routes: ['route_id', 'supplier_id', 'origin', 'destination'],
  alerts: ['alert_id', 'location', 'status', 'severity'],
};

class RowReader {
  constructor(private row: Row, private rowLabel: string, private warnings: string[]) {}

  str(field: string, fallback = ''): string {
    return (this.row[field] ?? '').trim() || fallback;
  }

  num(field: string, fallback: number, opts: { min?: number; required?: boolean } = {}): number {
    const raw = this.str(field);
    const n = Number(raw.replace(',', '.'));
    if (raw === '' || !Number.isFinite(n) || (opts.min !== undefined && n < opts.min)) {
      if (raw !== '' || opts.required) this.warnings.push(`${this.rowLabel}: invalid ${field} "${raw}" – using ${fallback}.`);
      return fallback;
    }
    return n;
  }

  optionalNum(field: string): number | null {
    const raw = this.str(field);
    if (raw === '') return null;
    const n = Number(raw.replace(',', '.'));
    if (!Number.isFinite(n)) {
      this.warnings.push(`${this.rowLabel}: invalid ${field} "${raw}" – ignored.`);
      return null;
    }
    return n;
  }

  date(field: string): string | null {
    const raw = this.str(field);
    if (raw === '') return null;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(raw) || Number.isNaN(new Date(raw + 'T00:00:00').getTime())) {
      this.warnings.push(`${this.rowLabel}: invalid ${field} "${raw}" (expected YYYY-MM-DD) – ignored.`);
      return null;
    }
    return raw;
  }

  dateTime(field: string): string | null {
    const raw = this.str(field);
    if (raw === '') return null;
    if (Number.isNaN(new Date(raw).getTime())) {
      this.warnings.push(`${this.rowLabel}: invalid ${field} "${raw}" – ignored.`);
      return null;
    }
    return raw;
  }

  bool(field: string): boolean {
    return ['true', 'yes', '1', 'y'].includes(this.str(field).toLowerCase());
  }

  enumOf<T extends string>(field: string, allowed: readonly T[], fallback: T): T {
    const raw = this.str(field).toUpperCase() as T;
    if (allowed.includes(raw)) return raw;
    this.warnings.push(`${this.rowLabel}: invalid ${field} "${this.str(field)}" – using ${fallback}.`);
    return fallback;
  }
}

function parseRows(dataset: DatasetKey, text: string): { rows: Row[]; warnings: string[] } {
  const result = Papa.parse<Row>(text.trim(), {
    header: true,
    skipEmptyLines: 'greedy',
    transformHeader: (h) => h.trim().toLowerCase(),
  });
  const columns = result.meta.fields ?? [];
  const missing = REQUIRED_COLUMNS[dataset].filter((c) => !columns.includes(c));
  if (missing.length > 0) {
    throw new DatasetError(dataset, `${DATASET_FILES[dataset].fileName} is missing required column(s): ${missing.join(', ')}.`);
  }
  const warnings = result.errors.slice(0, 10).map((e) => `Row ${(e.row ?? 0) + 2}: ${e.message}`);
  return { rows: result.data, warnings };
}

function withIds<T extends { id: string }>(
  dataset: DatasetKey,
  rows: Row[],
  idField: string,
  warnings: string[],
  map: (r: RowReader, id: string) => T,
): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  rows.forEach((row, i) => {
    const label = `${DATASET_FILES[dataset].fileName} row ${i + 2}`;
    const id = (row[idField] ?? '').trim();
    if (!id) {
      warnings.push(`${label}: missing ${idField} – row skipped.`);
      return;
    }
    if (seen.has(id)) {
      warnings.push(`${label}: duplicate ${idField} "${id}" – row skipped.`);
      return;
    }
    seen.add(id);
    out.push(map(new RowReader(row, `${label} (${id})`, warnings), id));
  });
  if (out.length === 0) throw new DatasetError(dataset, `${DATASET_FILES[dataset].fileName} contains no valid records.`);
  return out;
}

export function parseInventory(text: string): ParseResult<Product> {
  const { rows, warnings } = parseRows('inventory', text);
  const records = withIds('inventory', rows, 'product_id', warnings, (r, id) => {
    const minStock = r.num('minimum_stock', 0, { min: 0, required: true });
    let maxStock = r.num('maximum_stock', minStock, { min: 0, required: true });
    if (maxStock < minStock) {
      warnings.push(`inventory.csv (${id}): maximum_stock ${maxStock} is below minimum_stock ${minStock} – using minimum as maximum.`);
      maxStock = minStock;
    }
    return {
      id,
      name: r.str('product_name', id),
      category: r.str('category', 'Uncategorised'),
      currentStock: r.num('current_stock', 0, { min: 0, required: true }),
      minStock,
      maxStock,
      unit: r.str('unit', 'pcs'),
      expirationDate: r.date('expiration_date'),
      supplierId: r.str('supplier_id'),
      unitPrice: r.optionalNum('unit_price_uah'),
      shelfLocation: r.str('shelf_location', '—'),
    };
  });
  return { records, warnings };
}

export function parseSuppliers(text: string): ParseResult<Supplier> {
  const { rows, warnings } = parseRows('suppliers', text);
  const records = withIds('suppliers', rows, 'supplier_id', warnings, (r, id) => ({
    id,
    name: r.str('supplier_name', id),
    category: r.str('category', '—'),
    district: r.str('district', '—'),
    mapX: r.num('map_x', 500),
    mapY: r.num('map_y', 350),
    primaryRouteId: r.str('primary_route_id'),
    suppliedProductIds: r
      .str('supplied_product_ids')
      .split(/[;|]/)
      .map((s) => s.trim())
      .filter(Boolean),
    leadTimeHours: r.num('lead_time_hours', 24, { min: 0 }),
    reliabilityPct: r.num('reliability_pct', 0, { min: 0 }),
    contactPhone: r.str('contact_phone', '—'),
  }));
  return { records, warnings };
}

function parseWaypoints(raw: string, label: string, warnings: string[]): MapPoint[] {
  const points = raw
    .split(';')
    .map((pair) => pair.trim().split(/\s+/).map(Number))
    .filter((p) => p.length === 2 && p.every(Number.isFinite))
    .map(([x, y]) => ({ x, y }));
  if (raw && points.length < 2) warnings.push(`${label}: waypoints could not be parsed – route not drawn on map.`);
  return points;
}

export function parseRoutes(text: string): ParseResult<DeliveryRoute> {
  const { rows, warnings } = parseRows('routes', text);
  const records = withIds('routes', rows, 'route_id', warnings, (r, id) => ({
    id,
    name: r.str('route_name', id),
    supplierId: r.str('supplier_id'),
    origin: r.str('origin', '—'),
    destination: r.str('destination', '—'),
    waypoints: parseWaypoints(r.str('waypoints'), `delivery_routes.csv (${id})`, warnings),
    distanceKm: r.num('distance_km', 0, { min: 0 }),
    normalDurationMin: r.num('normal_duration_min', 0, { min: 0 }),
    nextDeparture: /^\d{1,2}:\d{2}$/.test(r.str('next_departure')) ? r.str('next_departure') : '—',
    alternativeRouteId: r.str('alternative_route_id') || null,
    isAlternative: r.bool('is_alternative'),
  }));
  return { records, warnings };
}

export function parseAlerts(text: string): ParseResult<AirAlert> {
  const { rows, warnings } = parseRows('alerts', text);
  const records = withIds('alerts', rows, 'alert_id', warnings, (r, id) => ({
    id,
    location: r.str('location', '—'),
    status: r.enumOf<AlertStatus>('status', ['ACTIVE', 'INACTIVE'], 'INACTIVE'),
    severity: r.enumOf<AlertSeverity>('severity', ['LOW', 'MEDIUM', 'HIGH'], 'MEDIUM'),
    affectedSupplierId: r.str('affected_supplier_id') || null,
    affectedRouteId: r.str('affected_route_id') || null,
    startTime: r.dateTime('start_time'),
    endTime: r.dateTime('end_time'),
    zoneX: r.num('zone_x', -1000),
    zoneY: r.num('zone_y', -1000),
    zoneRadius: r.num('zone_radius', 0, { min: 0 }),
    description: r.str('description'),
  }));
  return { records, warnings };
}

export const PARSERS = {
  inventory: parseInventory,
  suppliers: parseSuppliers,
  routes: parseRoutes,
  alerts: parseAlerts,
} as const;

export async function fetchDatasetText(key: DatasetKey): Promise<string> {
  const { path, fileName } = DATASET_FILES[key];
  let res: Response;
  try {
    res = await fetch(path, { cache: 'no-store' });
  } catch {
    throw new DatasetError(key, `Could not reach ${fileName}. Check that the development server is running.`);
  }
  if (!res.ok) throw new DatasetError(key, `Could not load ${fileName} (HTTP ${res.status}).`);
  const text = await res.text();
  if (text.trimStart().startsWith('<')) throw new DatasetError(key, `${fileName} was not found in /public/data.`);
  return text;
}

/** Cross-dataset integrity checks (dangling references) reported as warnings. */
export function crossValidate(data: { products: Product[]; suppliers: Supplier[]; routes: DeliveryRoute[]; alerts: AirAlert[] }): Partial<Record<DatasetKey, string[]>> {
  const supplierIds = new Set(data.suppliers.map((s) => s.id));
  const routeIds = new Set(data.routes.map((r) => r.id));
  const out: Partial<Record<DatasetKey, string[]>> = {};
  const add = (k: DatasetKey, msg: string) => (out[k] ??= []).push(msg);
  data.products.forEach((p) => {
    if (!supplierIds.has(p.supplierId)) add('inventory', `${p.id}: supplier "${p.supplierId}" not found in suppliers.csv.`);
  });
  data.suppliers.forEach((s) => {
    if (s.primaryRouteId && !routeIds.has(s.primaryRouteId)) add('suppliers', `${s.id}: primary route "${s.primaryRouteId}" not found in delivery_routes.csv.`);
  });
  data.routes.forEach((r) => {
    if (!supplierIds.has(r.supplierId)) add('routes', `${r.id}: supplier "${r.supplierId}" not found in suppliers.csv.`);
    if (r.alternativeRouteId && !routeIds.has(r.alternativeRouteId)) add('routes', `${r.id}: alternative route "${r.alternativeRouteId}" not found.`);
  });
  data.alerts.forEach((a) => {
    if (a.affectedSupplierId && !supplierIds.has(a.affectedSupplierId)) add('alerts', `${a.id}: supplier "${a.affectedSupplierId}" not found.`);
    if (a.affectedRouteId && !routeIds.has(a.affectedRouteId)) add('alerts', `${a.id}: route "${a.affectedRouteId}" not found.`);
  });
  return out;
}
