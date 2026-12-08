export interface Product {
  id: string;
  name: string;
  category: string;
  currentStock: number;
  minStock: number;
  maxStock: number;
  unit: string;
  /** ISO date (YYYY-MM-DD) or null when the CSV value is missing/invalid. */
  expirationDate: string | null;
  supplierId: string;
  unitPrice: number | null;
  shelfLocation: string;
}

export type StockLevel = 'UNDERSTOCKED' | 'NORMAL' | 'OVERSTOCKED';

/** Status values shown in the inventory table. A product can carry a stock level and NEAR_EXPIRATION at the same time. */
export type StockStatus = StockLevel | 'NEAR_EXPIRATION';

export type ExpiryState = 'OK' | 'NEAR_EXPIRATION' | 'EXPIRING_SOON' | 'EXPIRED' | 'UNKNOWN';

export interface ProductAssessment {
  productId: string;
  stockLevel: StockLevel;
  /** current / minimum (Infinity when minimum is 0). */
  ratioToMinimum: number;
  daysToExpiry: number | null;
  expiry: ExpiryState;
  statuses: StockStatus[];
}
