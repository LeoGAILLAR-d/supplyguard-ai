import type { AlertSeverity } from './alerts';

export interface MapPoint {
  x: number;
  y: number;
}

export interface DeliveryRoute {
  id: string;
  name: string;
  supplierId: string;
  origin: string;
  destination: string;
  waypoints: MapPoint[];
  distanceKm: number;
  normalDurationMin: number;
  /** HH:MM scheduled departure for the next delivery. */
  nextDeparture: string;
  alternativeRouteId: string | null;
  isAlternative: boolean;
}

export type RouteStatus = 'NORMAL' | 'AT_RISK' | 'BLOCKED' | 'ALTERNATIVE_AVAILABLE';

export interface RouteAlertIntersection {
  alertId: string;
  severity: AlertSeverity;
  /** explicit = listed in air_alerts.csv, geometric = route polyline crosses the simulated zone. */
  basis: 'explicit' | 'geometric' | 'explicit+geometric';
  minDistance: number;
}

export interface RouteAssessment {
  routeId: string;
  status: RouteStatus;
  intersections: RouteAlertIntersection[];
  suggestedAlternativeRouteId: string | null;
  /** Set on an alternative route when the primary route it backs up is disrupted. */
  backsUpRouteId: string | null;
  note: string;
}

export type RouteDecision = 'ACCEPTED' | 'REJECTED';
