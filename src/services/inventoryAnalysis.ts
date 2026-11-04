/** Deterministic per-product assessment: stock level against thresholds and days to expiry. */
import { EXPIRY_CRITICAL_DAYS, EXPIRY_WARNING_DAYS } from '../config';
import type { ExpiryState, Product, ProductAssessment, StockLevel, StockStatus } from '../types';

const DAY_MS = 86_400_000;

function dayNumber(isoDate: string): number {
  const [y, m, d] = isoDate.slice(0, 10).split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / DAY_MS);
}

export function daysBetween(fromIsoDate: string, toIsoDate: string): number {
  return dayNumber(toIsoDate) - dayNumber(fromIsoDate);
}

export function stockLevelOf(p: Product): StockLevel {
  if (p.currentStock < p.minStock) return 'UNDERSTOCKED';
  if (p.currentStock > p.maxStock) return 'OVERSTOCKED';
  return 'NORMAL';
}

export function assessProduct(p: Product, referenceDate: string): ProductAssessment {
  const stockLevel = stockLevelOf(p);
  const daysToExpiry = p.expirationDate ? daysBetween(referenceDate, p.expirationDate) : null;
  let expiry: ExpiryState = 'UNKNOWN';
  if (daysToExpiry !== null) {
    if (daysToExpiry < 0) expiry = 'EXPIRED';
    else if (daysToExpiry <= EXPIRY_CRITICAL_DAYS) expiry = 'EXPIRING_SOON';
    else if (daysToExpiry <= EXPIRY_WARNING_DAYS) expiry = 'NEAR_EXPIRATION';
    else expiry = 'OK';
  }
  const statuses: StockStatus[] = [stockLevel];
  if (expiry === 'EXPIRED' || expiry === 'EXPIRING_SOON' || expiry === 'NEAR_EXPIRATION') statuses.push('NEAR_EXPIRATION');
  return {
    productId: p.id,
    stockLevel,
    ratioToMinimum: p.minStock > 0 ? p.currentStock / p.minStock : Infinity,
    daysToExpiry,
    expiry,
    statuses,
  };
}

export function assessProducts(products: Product[], referenceDate: string): Record<string, ProductAssessment> {
  return Object.fromEntries(products.map((p) => [p.id, assessProduct(p, referenceDate)]));
}

export function isNearExpiry(a: ProductAssessment): boolean {
  return a.statuses.includes('NEAR_EXPIRATION');
}
