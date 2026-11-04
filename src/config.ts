import type { AppSettings, DatasetKey } from './types';

export const APP_NAME = 'SupplyGuard AI';
export const APP_SUBTITLE = 'Intelligent Supermarket Operations & Risk Management';

/** Date the bundled mock datasets were authored for. Expiry checks use it by default so the demo stays stable. */
export const DATASET_SNAPSHOT_DATE = '2026-11-04';

export const EXPIRY_CRITICAL_DAYS = 3;
export const EXPIRY_WARNING_DAYS = 7;

export const DATASET_FILES: Record<DatasetKey, { label: string; fileName: string; path: string }> = {
  inventory: { label: 'Inventory', fileName: 'inventory.csv', path: '/data/inventory.csv' },
  suppliers: { label: 'Suppliers', fileName: 'suppliers.csv', path: '/data/suppliers.csv' },
  routes: { label: 'Delivery routes', fileName: 'delivery_routes.csv', path: '/data/delivery_routes.csv' },
  alerts: { label: 'Air raid alerts (simulated)', fileName: 'air_alerts.csv', path: '/data/air_alerts.csv' },
};

export const DEFAULT_SETTINGS: AppSettings = {
  storeName: 'Kashtan Market #7',
  storeLocation: 'Solomianskyi District, Kyiv, Ukraine',
  managerName: 'Olena Kovalenko',
  referenceDateMode: 'dataset',
};

export const STORAGE_PREFIX = 'supplyguard.';
