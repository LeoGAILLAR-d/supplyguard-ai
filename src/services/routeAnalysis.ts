/**
 * Route and supplier exposure to simulated alerts.
 * A route is affected when an ACTIVE alert explicitly lists it in air_alerts.csv, or when the route
 * polyline crosses the alert's simulated danger zone on the schematic map (no real road routing).
 */
import { distanceToPolyline } from '../utils/geometry';
import type {
  AirAlert,
  AlertImpact,
  AlertSeverity,
  DeliveryRoute,
  RouteAlertIntersection,
  RouteAssessment,
  Supplier,
  SupplierImpact,
} from '../types';

const SEVERITY_RANK: Record<AlertSeverity, number> = { LOW: 1, MEDIUM: 2, HIGH: 3 };

export function maxSeverity(severities: AlertSeverity[]): AlertSeverity | null {
  return severities.reduce<AlertSeverity | null>((m, s) => (m === null || SEVERITY_RANK[s] > SEVERITY_RANK[m] ? s : m), null);
}

function insideZone(alert: AirAlert, x: number, y: number): boolean {
  return alert.zoneRadius > 0 && Math.hypot(x - alert.zoneX, y - alert.zoneY) <= alert.zoneRadius;
}

/** Intersections between one route and the given alerts, regardless of alert status. */
export function routeIntersections(route: DeliveryRoute, alerts: AirAlert[]): RouteAlertIntersection[] {
  const out: RouteAlertIntersection[] = [];
  for (const alert of alerts) {
    const dist = distanceToPolyline({ x: alert.zoneX, y: alert.zoneY }, route.waypoints);
    const geometric = alert.zoneRadius > 0 && dist <= alert.zoneRadius;
    const explicit = alert.affectedRouteId === route.id;
    if (!geometric && !explicit) continue;
    out.push({
      alertId: alert.id,
      severity: alert.severity,
      basis: explicit && geometric ? 'explicit+geometric' : explicit ? 'explicit' : 'geometric',
      minDistance: Math.round(dist),
    });
  }
  return out;
}

/** Which routes and suppliers each alert would affect if active (used by the Alerts page and the map). */
export function computeAlertImpacts(alerts: AirAlert[], routes: DeliveryRoute[], suppliers: Supplier[]): Record<string, AlertImpact> {
  return Object.fromEntries(
    alerts.map((alert) => {
      const routeIds = routes.filter((r) => routeIntersections(r, [alert]).length > 0).map((r) => r.id);
      const supplierIds = new Set<string>();
      if (alert.affectedSupplierId) supplierIds.add(alert.affectedSupplierId);
      routes.filter((r) => routeIds.includes(r.id) && !r.isAlternative).forEach((r) => supplierIds.add(r.supplierId));
      suppliers.filter((s) => insideZone(alert, s.mapX, s.mapY)).forEach((s) => supplierIds.add(s.id));
      return [alert.id, { alertId: alert.id, routeIds, supplierIds: [...supplierIds] }];
    }),
  );
}

export function assessRoutes(routes: DeliveryRoute[], alerts: AirAlert[]): Record<string, RouteAssessment> {
  const active = alerts.filter((a) => a.status === 'ACTIVE');
  const byId = new Map(routes.map((r) => [r.id, r]));
  const result: Record<string, RouteAssessment> = {};

  // Pass 1: direct exposure to active simulated zones.
  for (const route of routes) {
    const intersections = routeIntersections(route, active);
    const sev = maxSeverity(intersections.map((i) => i.severity));
    result[route.id] = {
      routeId: route.id,
      status: sev === null ? 'NORMAL' : sev === 'HIGH' ? 'BLOCKED' : 'AT_RISK',
      intersections,
      suggestedAlternativeRouteId: null,
      backsUpRouteId: null,
      note: sev === null ? 'No active simulated alert intersects this route.' : '',
    };
  }

  // Pass 2: alternatives for disrupted routes.
  for (const route of routes) {
    const a = result[route.id];
    if (a.status === 'NORMAL' || a.status === 'ALTERNATIVE_AVAILABLE') continue;
    const alertList = a.intersections.map((i) => i.alertId).join(', ');
    const alt = route.alternativeRouteId ? byId.get(route.alternativeRouteId) : undefined;
    const altState = alt ? result[alt.id] : undefined;
    if (alt && altState && (altState.status === 'NORMAL' || altState.status === 'ALTERNATIVE_AVAILABLE')) {
      a.suggestedAlternativeRouteId = alt.id;
      a.note = `Affected by simulated alert ${alertList}. Alternative route ${alt.id} (${alt.name}) does not intersect any active simulated zone.`;
      if (!route.isAlternative) {
        altState.status = 'ALTERNATIVE_AVAILABLE';
        altState.backsUpRouteId = route.id;
        altState.note = `Available as an alternative to disrupted route ${route.id}.`;
      }
    } else if (alt) {
      a.note = `Affected by simulated alert ${alertList}. The listed alternative ${alt.id} is also affected.`;
    } else {
      a.note = `Affected by simulated alert ${alertList}. No alternative route is available in the provided dataset.`;
    }
  }
  return result;
}

export function isRouteDisrupted(a: RouteAssessment | undefined): boolean {
  return a?.status === 'AT_RISK' || a?.status === 'BLOCKED';
}

export function assessSuppliers(
  suppliers: Supplier[],
  routes: DeliveryRoute[],
  alerts: AirAlert[],
  routeAssessments: Record<string, RouteAssessment>,
): Record<string, SupplierImpact> {
  const active = alerts.filter((a) => a.status === 'ACTIVE');
  return Object.fromEntries(
    suppliers.map((s) => {
      const reasons: string[] = [];
      const alertIds = new Set<string>();
      let locationInZone = false;
      for (const a of active) {
        if (insideZone(a, s.mapX, s.mapY)) {
          locationInZone = true;
          alertIds.add(a.id);
          reasons.push(`Supplier location lies inside the simulated zone of alert ${a.id}.`);
        } else if (a.affectedSupplierId === s.id) {
          alertIds.add(a.id);
          reasons.push(`Listed as affected supplier in simulated alert ${a.id}.`);
        }
      }
      const primary = routeAssessments[s.primaryRouteId];
      if (isRouteDisrupted(primary)) {
        primary.intersections.forEach((i) => alertIds.add(i.alertId));
        reasons.push(`Primary route ${s.primaryRouteId} is ${primary.status === 'BLOCKED' ? 'BLOCKED' : 'AT RISK'}.`);
      }
      let usableRouteId: string | null = null;
      if (!locationInZone) {
        if (primary && !isRouteDisrupted(primary)) usableRouteId = s.primaryRouteId;
        else if (primary?.suggestedAlternativeRouteId) usableRouteId = primary.suggestedAlternativeRouteId;
        else if (!primary) usableRouteId = routes.find((r) => r.supplierId === s.id && !isRouteDisrupted(routeAssessments[r.id]))?.id ?? null;
      }
      const impact: SupplierImpact = { supplierId: s.id, disrupted: alertIds.size > 0, alertIds: [...alertIds], usableRouteId, reasons };
      return [s.id, impact];
    }),
  );
}
