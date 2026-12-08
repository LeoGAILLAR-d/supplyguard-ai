export interface Supplier {
  id: string;
  name: string;
  category: string;
  district: string;
  /** Position on the schematic (non-geographic) map, 0–1000 × 0–700. */
  mapX: number;
  mapY: number;
  primaryRouteId: string;
  suppliedProductIds: string[];
  leadTimeHours: number;
  reliabilityPct: number;
  contactPhone: string;
}

export interface SupplierImpact {
  supplierId: string;
  disrupted: boolean;
  alertIds: string[];
  /** Route the supplier can still use (primary if unaffected, otherwise an unaffected alternative), or null. */
  usableRouteId: string | null;
  reasons: string[];
}
