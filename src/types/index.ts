export * from './inventory';
export * from './suppliers';
export * from './alerts';
export * from './routes';
export * from './recommendations';

export type DatasetKey = 'inventory' | 'suppliers' | 'routes' | 'alerts';

export interface Datasets {
  products: import('./inventory').Product[];
  suppliers: import('./suppliers').Supplier[];
  routes: import('./routes').DeliveryRoute[];
  alerts: import('./alerts').AirAlert[];
}

export interface DatasetMeta {
  key: DatasetKey;
  label: string;
  fileName: string;
  origin: 'default' | 'upload';
  rowCount: number;
  warnings: string[];
  loadedAt: string;
}

export interface AppSettings {
  storeName: string;
  storeLocation: string;
  managerName: string;
  referenceDateMode: 'dataset' | 'today';
  /** Optional Gemini API key; when set, the daily briefing is written by Gemini. Stored only in localStorage. */
  geminiApiKey?: string;
}
