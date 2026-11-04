export type AlertStatus = 'ACTIVE' | 'INACTIVE';
export type AlertSeverity = 'LOW' | 'MEDIUM' | 'HIGH';

/** A fictional, simulated air raid alert. Never sourced from real monitoring services. */
export interface AirAlert {
  id: string;
  location: string;
  status: AlertStatus;
  severity: AlertSeverity;
  affectedSupplierId: string | null;
  affectedRouteId: string | null;
  startTime: string | null;
  endTime: string | null;
  zoneX: number;
  zoneY: number;
  zoneRadius: number;
  description: string;
}

export interface AlertImpact {
  alertId: string;
  routeIds: string[];
  supplierIds: string[];
}
