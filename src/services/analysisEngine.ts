/**
 * Simulated AI analysis engine (rule-based, deterministic).
 *
 * This module contains NO language model. It applies the documented rules below to the
 * loaded datasets and returns structured recommendations with the dataset values that
 * triggered them. It is wrapped by RuleBasedAnalysisProvider (see ./providers) so that a
 * future LLM-backed provider can be swapped in without touching the UI.
 *
 *  R1 Understocking        current < minimum → restock (CRITICAL < 50% of min, otherwise HIGH)
 *  R2 Overstocking         current > maximum → postpone/reduce orders
 *  R3 Expiration           ≤ 3 days → prioritise sale (HIGH), ≤ 7 days → warning (MEDIUM)
 *  R4 Supplier disruption  supplier tied to an ACTIVE alert + understocked product → alternative supplier
 *  R5 Route disruption     ACTIVE alert on a route → AT RISK / BLOCKED, suggest alternative route if present
 *  R6 Combined analysis    low stock + supplier/route disruption → priority raised one level
 *  R7 No noise             normal stock and no disruption → no recommendation
 *  R8 Evidence             every recommendation lists the dataset values it is based on
 */
import { EXPIRY_CRITICAL_DAYS } from '../config';
import { listJoin, pct, plural, formatDate } from '../utils/format';
import { assessProducts } from './inventoryAnalysis';
import { assessRoutes, assessSuppliers, isRouteDisrupted, maxSeverity } from './routeAnalysis';
import type {
  AirAlert,
  AnalysisResult,
  AnalysisSummary,
  Datasets,
  DeliveryRoute,
  Evidence,
  Priority,
  Product,
  ProductAssessment,
  Recommendation,
  RecommendationOption,
  RouteAssessment,
  Supplier,
  SupplierImpact,
} from '../types';

export interface AnalysisInput extends Datasets {
  /** YYYY-MM-DD date used for expiry calculations. */
  referenceDate: string;
}

export type EngineOutput = Omit<AnalysisResult, 'providerId' | 'providerName'>;

interface Ctx {
  input: AnalysisInput;
  products: Map<string, Product>;
  suppliers: Map<string, Supplier>;
  routes: Map<string, DeliveryRoute>;
  alerts: Map<string, AirAlert>;
  productAssessments: Record<string, ProductAssessment>;
  routeAssessments: Record<string, RouteAssessment>;
  supplierImpacts: Record<string, SupplierImpact>;
}

const RAISE: Record<Priority, Priority> = { LOW: 'MEDIUM', MEDIUM: 'HIGH', HIGH: 'CRITICAL', CRITICAL: 'CRITICAL' };
const STATUS_LABEL = { NORMAL: 'NORMAL', AT_RISK: 'AT RISK', BLOCKED: 'BLOCKED', ALTERNATIVE_AVAILABLE: 'ALTERNATIVE AVAILABLE' } as const;

// ---------- evidence helpers ----------

const ev = (source: Evidence['source'], recordId: string, field: string, value: string | number, note?: string): Evidence => ({
  source,
  recordId,
  field,
  value: String(value),
  note,
});

function stockEvidence(p: Product, a: ProductAssessment): Evidence[] {
  return [
    ev('inventory.csv', p.id, 'current_stock', `${p.currentStock} ${p.unit}`),
    ev('inventory.csv', p.id, 'minimum_stock', `${p.minStock} ${p.unit}`),
    ev('inventory.csv', p.id, 'maximum_stock', `${p.maxStock} ${p.unit}`),
    ev('derived', p.id, 'stock_vs_minimum', pct(a.ratioToMinimum), 'current_stock ÷ minimum_stock'),
  ];
}

function alertEvidence(alert: AirAlert): Evidence[] {
  return [
    ev('air_alerts.csv', alert.id, 'status', alert.status, 'Simulated alert'),
    ev('air_alerts.csv', alert.id, 'severity', alert.severity),
    ev('air_alerts.csv', alert.id, 'location', alert.location),
  ];
}

function routeEvidence(ctx: Ctx, routeId: string): Evidence[] {
  const ra = ctx.routeAssessments[routeId];
  if (!ra) return [];
  const out: Evidence[] = [ev('derived', routeId, 'route_status', STATUS_LABEL[ra.status])];
  for (const i of ra.intersections) {
    out.push(
      ev(
        'derived',
        routeId,
        'intersects_alert_zone',
        i.alertId,
        i.basis === 'explicit' ? 'listed in air_alerts.csv' : `route passes ${i.minDistance} map units from zone centre (radius ${ctx.alerts.get(i.alertId)?.zoneRadius ?? '?'})`,
      ),
    );
  }
  return out;
}

// ---------- quantity & scoring ----------

/** Order up to twice the minimum (capped at maximum), rounded up to a multiple of 10 (or 5 for small items). */
function restockQuantity(p: Product): number {
  const target = Math.min(p.maxStock, p.minStock * 2);
  const gap = Math.max(target - p.currentStock, p.minStock - p.currentStock, 1);
  const step = p.minStock >= 20 ? 10 : 5;
  return Math.ceil(gap / step) * step;
}

function bridgingQuantity(p: Product): number {
  const gap = Math.max(p.minStock - p.currentStock, 1);
  const step = p.minStock >= 20 ? 10 : 5;
  return Math.ceil(gap / step) * step;
}

const PRIORITY_BASE: Record<Priority, number> = { CRITICAL: 75, HIGH: 55, MEDIUM: 35, LOW: 15 };
const clampScore = (n: number) => Math.max(1, Math.min(99, Math.round(n)));

// ---------- alternatives ----------

function alternativeSuppliers(ctx: Ctx, p: Product): Supplier[] {
  return [...ctx.suppliers.values()]
    .filter((s) => s.id !== p.supplierId && s.suppliedProductIds.includes(p.id))
    .filter((s) => ctx.supplierImpacts[s.id]?.usableRouteId && !ctx.supplierImpacts[s.id].disrupted)
    .sort((a, b) => b.reliabilityPct - a.reliabilityPct || a.leadTimeHours - b.leadTimeHours);
}

function blockedAlternativeSuppliers(ctx: Ctx, p: Product): Supplier[] {
  return [...ctx.suppliers.values()].filter(
    (s) => s.id !== p.supplierId && s.suppliedProductIds.includes(p.id) && ctx.supplierImpacts[s.id]?.disrupted,
  );
}

function supplierEvidence(s: Supplier, productId: string): Evidence[] {
  return [
    ev('suppliers.csv', s.id, 'supplied_product_ids', `includes ${productId}`),
    ev('suppliers.csv', s.id, 'primary_route_id', s.primaryRouteId),
    ev('suppliers.csv', s.id, 'lead_time_hours', `${s.leadTimeHours} h`),
    ev('suppliers.csv', s.id, 'reliability_pct', `${s.reliabilityPct}%`),
  ];
}

// ---------- rules ----------

/** R1 + R4 + R5 + R6: understocked products, with or without supplier disruption. */
function understockRules(ctx: Ctx): Recommendation[] {
  const out: Recommendation[] = [];
  for (const p of ctx.input.products) {
    const a = ctx.productAssessments[p.id];
    if (a.stockLevel !== 'UNDERSTOCKED') continue;

    const supplier = ctx.suppliers.get(p.supplierId);
    const impact = supplier ? ctx.supplierImpacts[supplier.id] : undefined;
    const basePriority: Priority = a.ratioToMinimum < 0.5 ? 'CRITICAL' : 'HIGH';
    const qty = restockQuantity(p);
    const supName = supplier?.name ?? p.supplierId;
    const problem = `Current stock of ${p.name} is ${p.currentStock} ${p.unit}, which is below the minimum threshold of ${p.minStock} ${p.unit} (${pct(a.ratioToMinimum)} of minimum).`;
    const evidence = [...stockEvidence(p, a), ev('inventory.csv', p.id, 'supplier_id', p.supplierId)];
    const additionalRisks: string[] = [];
    const riskFactors = [`Stock at ${pct(a.ratioToMinimum)} of minimum`];
    let score = PRIORITY_BASE[basePriority] + (1 - Math.min(a.ratioToMinimum, 1)) * 20;

    if (a.daysToExpiry !== null && a.daysToExpiry <= 7) {
      additionalRisks.push(
        `The current batch expires on ${formatDate(p.expirationDate)} (${plural(Math.max(a.daysToExpiry, 0), 'day')}), so incoming stock should replace rather than extend it.`,
      );
      evidence.push(ev('inventory.csv', p.id, 'expiration_date', p.expirationDate ?? '—', `${a.daysToExpiry} days from reference date`));
      score += 3;
    }

    const altSuppliers = alternativeSuppliers(ctx, p);
    const options: RecommendationOption[] = [];

    if (supplier && impact?.disrupted) {
      // ---- Combined analysis (R4/R5/R6) ----
      const alerts = impact.alertIds.map((id) => ctx.alerts.get(id)).filter((x): x is AirAlert => !!x);
      const primaryRa = ctx.routeAssessments[supplier.primaryRouteId];
      const sev = maxSeverity(alerts.map((x) => x.severity));
      const routeText = primaryRa && isRouteDisrupted(primaryRa) ? `delivery route ${supplier.primaryRouteId} (${STATUS_LABEL[primaryRa.status]})` : 'operations';
      additionalRisks.unshift(
        `The usual supplier, ${supplier.name}, has ${routeText} affected by active simulated air raid alert ${listJoin(alerts.map((x) => `${x.id} (${x.severity})`))}.`,
      );
      alerts.forEach((x) => evidence.push(...alertEvidence(x)));
      evidence.push(...routeEvidence(ctx, supplier.primaryRouteId));
      riskFactors.push(`Supplier ${supplier.id} disrupted by ${impact.alertIds.join(', ')}`);
      score += sev === 'HIGH' ? 18 : sev === 'MEDIUM' ? 12 : 6;

      const altRouteId = impact.usableRouteId && impact.usableRouteId !== supplier.primaryRouteId ? impact.usableRouteId : null;
      if (altRouteId) {
        const altRoute = ctx.routes.get(altRouteId)!;
        options.push({
          optionId: `alt-route-${altRouteId}`,
          title: `Use Alternative Delivery Route – ${p.name}`,
          action: `Ask ${supName} to deliver ${qty} ${p.unit} of ${p.name} via alternative route ${altRoute.id} (${altRoute.name}), which does not intersect any active simulated danger zone.`,
          reason: `Keeps the existing supplier relationship while avoiding the simulated disruption on ${supplier.primaryRouteId}. Expected travel time is ${altRoute.normalDurationMin} min instead of ${ctx.routes.get(supplier.primaryRouteId)?.normalDurationMin ?? '?'} min.`,
          evidence: [
            ev('delivery_routes.csv', supplier.primaryRouteId, 'alternative_route_id', altRoute.id),
            ev('delivery_routes.csv', altRoute.id, 'normal_duration_min', `${altRoute.normalDurationMin} min`),
            ...routeEvidence(ctx, altRoute.id),
          ],
        });
      }
      altSuppliers.forEach((alt, i) => {
        options.push({
          optionId: `alt-supplier-${alt.id}`,
          title: `Alternative Supplier Recommended – ${p.name}`,
          action: `Consider ordering ${qty} ${p.unit} of ${p.name} from ${alt.name}, whose delivery route ${ctx.supplierImpacts[alt.id].usableRouteId} is not affected by any active simulated alert.`,
          reason: `This could help prevent a product shortage while avoiding the potentially disrupted route of ${supName}. ${alt.name} lists ${p.id} in its product range (lead time ${alt.leadTimeHours} h, reliability ${alt.reliabilityPct}%).${i > 0 ? ' Ranked lower than the first alternative on reliability/lead time.' : ''}`,
          evidence: [...supplierEvidence(alt, p.id), ...routeEvidence(ctx, ctx.supplierImpacts[alt.id].usableRouteId!)],
        });
      });
      if (altSuppliers.length > 0) {
        const best = altSuppliers[0];
        const bridge = bridgingQuantity(p);
        options.push({
          optionId: `bridging-${best.id}`,
          title: `Bridging Order – ${p.name}`,
          action: `Order a smaller bridging quantity of ${bridge} ${p.unit} from ${best.name} to restore the minimum level, and schedule the remaining replenishment with ${supName} once simulated alert ${impact.alertIds.join(', ')} has ended.`,
          reason: `Limits dependence on a secondary supplier while still closing the gap to the ${p.minStock} ${p.unit} minimum.`,
          evidence: [ev('derived', p.id, 'gap_to_minimum', `${p.minStock - p.currentStock} ${p.unit}`, 'minimum_stock − current_stock')],
        });
      }
      const blockedAlts = blockedAlternativeSuppliers(ctx, p);
      if (options.length === 0) {
        options.push({
          optionId: 'no-alternative',
          title: `Supply Disruption – No Alternative Available – ${p.name}`,
          action: `Contact ${supName} to confirm a revised delivery time and monitor the simulated alert status. No unaffected alternative supplier or route for ${p.name} exists in the provided dataset${blockedAlts.length ? ` (${blockedAlts.map((s) => s.name).join(', ')} is also affected)` : ''}.`,
          reason: 'Insufficient information is available to recommend a diversion. The recommendation is limited to the data provided.',
          evidence: blockedAlts.map((s) => ev('suppliers.csv', s.id, 'supplied_product_ids', `includes ${p.id}`, 'also disrupted')),
        });
        riskFactors.push('No unaffected alternative in dataset');
        score += 6;
      }
      options.push({
        optionId: 'wait-monitor',
        title: `Postpone & Monitor – ${p.name}`,
        action: `Hold the order with ${supName} until the simulated alert ends, then place a standard order of ${qty} ${p.unit}. Re-run the analysis when alert conditions change.`,
        reason: `Lowest-effort option, but stock is currently ${p.currentStock} ${p.unit} and may run out before delivery resumes.`,
        evidence: [],
      });

      out.push({
        id: `SUPPLY_DISRUPTION:${p.id}`,
        type: 'SUPPLY_DISRUPTION',
        ruleIds: ['R1', 'R4', 'R5', 'R6'],
        priority: RAISE[basePriority],
        category: altRouteId && altSuppliers.length === 0 ? 'DELIVERY' : 'SUPPLIER',
        problem,
        additionalRisks,
        evidence,
        options,
        related: {
          productIds: [p.id],
          supplierIds: [supplier.id, ...altSuppliers.map((s) => s.id)],
          routeIds: [supplier.primaryRouteId, ...(altRouteId ? [altRouteId] : []), ...altSuppliers.map((s) => ctx.supplierImpacts[s.id].usableRouteId!)],
          alertIds: impact.alertIds,
        },
        riskScore: clampScore(score),
        riskFactors,
      });
      continue;
    }

    // ---- Plain understocking (R1) ----
    const route = supplier ? ctx.routes.get(supplier.primaryRouteId) : undefined;
    options.push({
      optionId: 'restock-primary',
      title: `Restock Required – ${p.name}`,
      action: `Place a restocking order of ${qty} ${p.unit} of ${p.name} with ${supName}${route ? ` (route ${route.id}, next departure ${route.nextDeparture})` : ''}.`,
      reason: `Brings stock to about ${p.currentStock + qty} ${p.unit}, above the ${p.minStock} ${p.unit} minimum and within the ${p.maxStock} ${p.unit} maximum. No active simulated alert affects this supplier.`,
      evidence: supplier ? [ev('suppliers.csv', supplier.id, 'lead_time_hours', `${supplier.leadTimeHours} h`), ...routeEvidence(ctx, supplier.primaryRouteId)] : [],
    });
    altSuppliers.forEach((alt) =>
      options.push({
        optionId: `alt-supplier-${alt.id}`,
        title: `Secondary Supplier Option – ${p.name}`,
        action: `Alternatively, order ${qty} ${p.unit} from ${alt.name} (lead time ${alt.leadTimeHours} h).`,
        reason: `Useful if ${supName} cannot meet the requested quantity. ${alt.name} lists ${p.id} in its range.`,
        evidence: supplierEvidence(alt, p.id),
      }),
    );
    options.push({
      optionId: 'expedite-minimum',
      title: `Expedited Partial Delivery – ${p.name}`,
      action: `Request an expedited delivery of ${bridgingQuantity(p)} ${p.unit} from ${supName} to reach the minimum level, and add the remainder to the next regular order.`,
      reason: 'Restores the minimum threshold faster with a smaller delivery.',
      evidence: [ev('derived', p.id, 'gap_to_minimum', `${p.minStock - p.currentStock} ${p.unit}`)],
    });
    out.push({
      id: `UNDERSTOCK:${p.id}`,
      type: 'UNDERSTOCK',
      ruleIds: ['R1'],
      priority: basePriority,
      category: 'INVENTORY',
      problem,
      additionalRisks,
      evidence,
      options,
      related: { productIds: [p.id], supplierIds: supplier ? [supplier.id] : [], routeIds: route ? [route.id] : [], alertIds: [] },
      riskScore: clampScore(score),
      riskFactors,
    });
  }
  return out;
}

/** R3 (expiry) — understocked products are handled in understockRules; overstock is merged in when both apply. */
function expiryRules(ctx: Ctx): Recommendation[] {
  const out: Recommendation[] = [];
  for (const p of ctx.input.products) {
    const a = ctx.productAssessments[p.id];
    if (a.daysToExpiry === null || a.daysToExpiry > 7 || a.stockLevel === 'UNDERSTOCKED') continue;
    const days = a.daysToExpiry;
    const overstocked = a.stockLevel === 'OVERSTOCKED';
    const evidence: Evidence[] = [
      ev('inventory.csv', p.id, 'expiration_date', p.expirationDate!),
      ev('derived', p.id, 'days_to_expiry', days, `from reference date ${formatDate(ctx.input.referenceDate)}`),
      ev('inventory.csv', p.id, 'current_stock', `${p.currentStock} ${p.unit}`),
    ];
    const additionalRisks: string[] = [];
    if (overstocked) {
      evidence.push(ev('inventory.csv', p.id, 'maximum_stock', `${p.maxStock} ${p.unit}`));
      additionalRisks.push(`Stock is also above the maximum (${p.currentStock} > ${p.maxStock} ${p.unit}), increasing the risk of write-offs.`);
    }
    const postpone = overstocked ? ` Also postpone the next order from ${ctx.suppliers.get(p.supplierId)?.name ?? p.supplierId}.` : '';
    const priceNote = p.unitPrice ? ` (current price ₴${p.unitPrice.toFixed(2)})` : '';
    const options: RecommendationOption[] = [];
    let priority: Priority;
    let problem: string;

    if (days < 0) {
      priority = 'CRITICAL';
      problem = `${p.name} passed its expiration date on ${formatDate(p.expirationDate)} with ${p.currentStock} ${p.unit} still recorded in stock.`;
      options.push({
        optionId: 'remove',
        title: `Expired Stock – Remove from Sale – ${p.name}`,
        action: `Remove the expired batch from the shelf, verify the physical count and record a write-off of ${p.currentStock} ${p.unit}.`,
        reason: 'Expired products must not be sold. Recorded stock is likely overstated until the write-off is recorded.',
        evidence: [],
      });
    } else if (days <= EXPIRY_CRITICAL_DAYS) {
      priority = 'HIGH';
      problem = `${p.name} expires in ${plural(days, 'day')} (${formatDate(p.expirationDate)}) with ${p.currentStock} ${p.unit} on hand.`;
      options.push(
        {
          optionId: 'markdown',
          title: `Prioritise Sale – ${p.name}`,
          action: `Apply a 25–30% markdown${priceNote} and move the batch to a high-visibility shelf position.${postpone}`,
          reason: `With ${plural(days, 'day')} remaining, a visible discount gives the best chance of selling the batch before expiry.`,
          evidence: [],
        },
        {
          optionId: 'redistribute',
          title: `Redistribute or Donate – ${p.name}`,
          action: `If the batch is unlikely to sell in time, arrange a donation or redistribution in line with store policy and food-safety regulations before ${formatDate(p.expirationDate)}.${postpone}`,
          reason: 'Reduces waste and write-off cost for stock that cannot be sold in time.',
          evidence: [],
        },
      );
    } else {
      priority = 'MEDIUM';
      problem = `${p.name} expires in ${plural(days, 'day')} (${formatDate(p.expirationDate)}).`;
      options.push(
        {
          optionId: 'fifo',
          title: `Expiry Warning – ${p.name}`,
          action: `Check shelf rotation (first-expiry-first-out), place this batch in front and review it again in ${plural(days - EXPIRY_CRITICAL_DAYS, 'day')}.${postpone}`,
          reason: `The product will enter the 3-day critical window on ${formatDate(addDays(p.expirationDate!, -EXPIRY_CRITICAL_DAYS))}.`,
          evidence: [],
        },
        {
          optionId: 'light-markdown',
          title: `Early Markdown – ${p.name}`,
          action: `Apply a moderate 10–15% discount${priceNote} now to increase sell-through before the critical window.`,
          reason: 'A smaller early discount usually costs less than a deep last-minute markdown.',
          evidence: [],
        },
      );
    }
    if (overstocked && days >= 0) priority = RAISE[priority] === 'CRITICAL' ? 'HIGH' : RAISE[priority];
    out.push({
      id: `EXPIRY:${p.id}`,
      type: 'EXPIRY',
      ruleIds: overstocked ? ['R3', 'R2'] : ['R3'],
      priority,
      category: 'INVENTORY',
      problem,
      additionalRisks,
      evidence,
      options,
      related: { productIds: [p.id], supplierIds: [p.supplierId], routeIds: [], alertIds: [] },
      riskScore: clampScore(PRIORITY_BASE[priority] + (7 - Math.max(days, 0)) * 2 + (overstocked ? 5 : 0)),
      riskFactors: [`${plural(Math.max(days, 0), 'day')} to expiry`, ...(overstocked ? ['Overstocked'] : [])],
    });
  }
  return out;
}

/** R2 overstocking (when not already covered by an expiry recommendation). */
function overstockRules(ctx: Ctx): Recommendation[] {
  const out: Recommendation[] = [];
  for (const p of ctx.input.products) {
    const a = ctx.productAssessments[p.id];
    if (a.stockLevel !== 'OVERSTOCKED') continue;
    if (a.daysToExpiry !== null && a.daysToExpiry <= 7) continue;
    const excess = p.currentStock - p.maxStock;
    const excessRatio = p.maxStock > 0 ? excess / p.maxStock : 1;
    const priority: Priority = excessRatio > 0.2 ? 'MEDIUM' : 'LOW';
    const supplier = ctx.suppliers.get(p.supplierId);
    out.push({
      id: `OVERSTOCK:${p.id}`,
      type: 'OVERSTOCK',
      ruleIds: ['R2'],
      priority,
      category: 'INVENTORY',
      problem: `${p.name} stock is ${p.currentStock} ${p.unit}, exceeding the maximum of ${p.maxStock} ${p.unit} by ${excess} ${p.unit} (${pct(excessRatio)} over).`,
      additionalRisks: a.daysToExpiry !== null ? [] : ['No expiration date recorded for this product.'],
      evidence: [...stockEvidence(p, a), ev('derived', p.id, 'excess_over_maximum', `${excess} ${p.unit}`)],
      options: [
        {
          optionId: 'postpone',
          title: `Adjust Orders – Overstocked ${p.name}`,
          action: `Postpone or reduce the next order from ${supplier?.name ?? p.supplierId} by approximately ${excess} ${p.unit} until stock returns below ${p.maxStock} ${p.unit}.`,
          reason: 'Avoids tying up storage space and working capital in excess stock.',
          evidence: [],
        },
        {
          optionId: 'promote',
          title: `Sell-Down Promotion – ${p.name}`,
          action: `Consider a temporary promotion or secondary display placement to sell down about ${excess} ${p.unit}.`,
          reason: `Expiry is ${a.daysToExpiry === null ? 'unknown' : `${a.daysToExpiry} days away`}, so the excess can be reduced gradually without deep discounts.`,
          evidence: p.expirationDate ? [ev('inventory.csv', p.id, 'expiration_date', p.expirationDate)] : [],
        },
      ],
      related: { productIds: [p.id], supplierIds: supplier ? [supplier.id] : [], routeIds: [], alertIds: [] },
      riskScore: clampScore(PRIORITY_BASE[priority] + Math.min(excessRatio, 1) * 15),
      riskFactors: [`${pct(excessRatio)} above maximum`],
    });
  }
  return out;
}

/** R5 route disruption for primary routes. */
function routeRules(ctx: Ctx): Recommendation[] {
  const out: Recommendation[] = [];
  for (const route of ctx.input.routes) {
    const ra = ctx.routeAssessments[route.id];
    if (route.isAlternative || !isRouteDisrupted(ra)) continue;
    const supplier = ctx.suppliers.get(route.supplierId);
    const alerts = ra.intersections.map((i) => ctx.alerts.get(i.alertId)).filter((x): x is AirAlert => !!x);
    const dependent = ctx.input.products.filter((p) => p.supplierId === route.supplierId);
    const lowDependent = dependent.filter((p) => ctx.productAssessments[p.id].stockLevel === 'UNDERSTOCKED');
    const alt = ra.suggestedAlternativeRouteId ? ctx.routes.get(ra.suggestedAlternativeRouteId) : undefined;
    const blocked = ra.status === 'BLOCKED';
    const options: RecommendationOption[] = [];
    if (alt) {
      options.push({
        optionId: `switch-${alt.id}`,
        title: `Switch to Alternative Route ${alt.id} – ${supplier?.name ?? route.supplierId}`,
        action: `Coordinate with ${supplier?.name ?? route.supplierId} to use alternative route ${alt.id} (${alt.name}) for today's deliveries. Review and confirm it on the Delivery Routes page.`,
        reason: `${alt.id} does not intersect any active simulated danger zone in the dataset. It is ${alt.distanceKm} km / ${alt.normalDurationMin} min versus ${route.distanceKm} km / ${route.normalDurationMin} min on ${route.id}. This does not mean the route is safe in reality.`,
        evidence: [ev('delivery_routes.csv', route.id, 'alternative_route_id', alt.id), ...routeEvidence(ctx, alt.id)],
      });
    } else {
      options.push({
        optionId: 'no-alt-route',
        title: `Delivery Route ${route.id} ${blocked ? 'Blocked' : 'At Risk'} – No Alternative Route`,
        action: `Confirm a revised delivery window with ${supplier?.name ?? route.supplierId}. No alternative route is available in the provided dataset for ${route.id}.`,
        reason: 'Insufficient route information is available to suggest a diversion; the schedule should be confirmed directly with the supplier.',
        evidence: [ev('delivery_routes.csv', route.id, 'alternative_route_id', '(empty)')],
      });
    }
    options.push({
      optionId: 'reschedule',
      title: `Reschedule Delivery – Route ${route.id}`,
      action: `Move the ${route.nextDeparture} departure on ${route.id} to after the simulated alert has ended and notify receiving staff of the change.`,
      reason: 'Keeps the usual route and supplier but accepts a delay.',
      evidence: [ev('delivery_routes.csv', route.id, 'next_departure', route.nextDeparture)],
    });
    const priority: Priority = blocked ? 'HIGH' : 'MEDIUM';
    out.push({
      id: `ROUTE_DISRUPTION:${route.id}`,
      type: 'ROUTE_DISRUPTION',
      ruleIds: ['R5'],
      priority,
      category: 'DELIVERY',
      problem: `Route ${route.id} (${route.name}) is ${blocked ? 'BLOCKED' : 'AT RISK'} because it intersects active simulated alert ${listJoin(alerts.map((x) => `${x.id} (${x.severity})`))}.`,
      additionalRisks: [
        `${plural(dependent.length, 'product')} depend on this route${lowDependent.length ? `, of which ${lowDependent.map((p) => p.name).join(', ')} ${lowDependent.length === 1 ? 'is' : 'are'} already understocked` : ''}.`,
      ],
      evidence: [
        ev('delivery_routes.csv', route.id, 'supplier_id', route.supplierId),
        ...routeEvidence(ctx, route.id),
        ...alerts.flatMap(alertEvidence),
        ...lowDependent.map((p) => ev('inventory.csv', p.id, 'current_stock', `${p.currentStock} ${p.unit}`, `minimum ${p.minStock}`)),
      ],
      options,
      related: {
        productIds: dependent.map((p) => p.id),
        supplierIds: [route.supplierId],
        routeIds: [route.id, ...(alt ? [alt.id] : [])],
        alertIds: alerts.map((x) => x.id),
      },
      riskScore: clampScore(PRIORITY_BASE[priority] + (blocked ? 10 : 4) + lowDependent.length * 4 + (alt ? 0 : 6)),
      riskFactors: [`Route ${STATUS_LABEL[ra.status]}`, `${lowDependent.length} understocked dependent products`, alt ? 'Alternative route available' : 'No alternative route'],
    });
  }
  return out;
}

/** Safety review whenever simulated alerts touch the store's supply network. */
function safetyRules(ctx: Ctx): Recommendation[] {
  const active = ctx.input.alerts.filter((a) => a.status === 'ACTIVE');
  const affectingRoutes = ctx.input.routes.filter((r) => isRouteDisrupted(ctx.routeAssessments[r.id]));
  if (active.length === 0 || affectingRoutes.length === 0) return [];
  const sev = maxSeverity(active.map((a) => a.severity))!;
  const priority: Priority = sev === 'HIGH' ? 'HIGH' : sev === 'MEDIUM' ? 'MEDIUM' : 'LOW';
  const supplierNames = [...new Set(affectingRoutes.map((r) => ctx.suppliers.get(r.supplierId)?.name ?? r.supplierId))];
  return [
    {
      id: 'SAFETY_REVIEW:network',
      type: 'SAFETY_REVIEW',
      ruleIds: ['R5'],
      priority,
      category: 'SAFETY',
      problem: `${plural(active.length, 'active simulated alert')} currently affect ${plural(affectingRoutes.length, 'delivery route')} serving the store.`,
      additionalRisks: ['This system does not make safety decisions. Always follow official civil-defence instructions.'],
      evidence: active.flatMap(alertEvidence),
      options: [
        {
          optionId: 'confirm-suppliers',
          title: 'Safety Check – Deliveries During Active Simulated Alerts',
          action: `Confirm with ${listJoin(supplierNames)} that their drivers are following their own safety procedures, and brief the receiving team on the store's shelter procedure.`,
          reason: 'Staff and driver safety takes priority over delivery schedules.',
          evidence: [],
        },
        {
          optionId: 'notify-staff',
          title: 'Notify Staff of Revised Delivery Schedule',
          action: 'Share the list of affected routes and expected delays with the receiving and shelf-replenishment teams.',
          reason: 'Avoids staff waiting in loading areas for deliveries that are delayed or suspended.',
          evidence: [],
        },
      ],
      related: {
        productIds: [],
        supplierIds: [...new Set(affectingRoutes.map((r) => r.supplierId))],
        routeIds: affectingRoutes.map((r) => r.id),
        alertIds: active.map((a) => a.id),
      },
      riskScore: clampScore(PRIORITY_BASE[priority] + active.length * 3),
      riskFactors: [`Highest active severity: ${sev}`],
    },
  ];
}

function addDays(isoDate: string, n: number): string {
  const d = new Date(isoDate + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

const PRIORITY_RANK: Record<Priority, number> = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 };

export function sortRecommendations(recs: Recommendation[]): Recommendation[] {
  return [...recs].sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || b.riskScore - a.riskScore);
}

function buildSummary(ctx: Ctx, recs: Recommendation[]): AnalysisSummary {
  const pa = Object.values(ctx.productAssessments);
  const understocked = pa.filter((a) => a.stockLevel === 'UNDERSTOCKED').length;
  const overstocked = pa.filter((a) => a.stockLevel === 'OVERSTOCKED').length;
  const nearExpiration = pa.filter((a) => a.statuses.includes('NEAR_EXPIRATION')).length;
  const activeAlerts = ctx.input.alerts.filter((a) => a.status === 'ACTIVE').length;
  const routesAtRisk = Object.values(ctx.routeAssessments).filter(isRouteDisrupted).length;
  const disruptedSuppliers = Object.values(ctx.supplierImpacts).filter((s) => s.disrupted).length;
  const byPriority: Record<Priority, number> = { CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0 };
  recs.forEach((r) => byPriority[r.priority]++);

  const critical = recs.filter((r) => r.priority === 'CRITICAL');
  const focusItems = [
    ...new Set(
      critical.flatMap((r) => (r.type === 'ROUTE_DISRUPTION' ? [] : r.related.productIds.slice(0, 1).map((id) => ctx.products.get(id)?.name ?? id))),
    ),
  ].slice(0, 3);

  if (recs.length === 0) {
    return {
      understocked, overstocked, nearExpiration, activeAlerts, routesAtRisk, disruptedSuppliers, byPriority, focusItems,
      text: 'Today’s analysis found no stock shortages, overstocking, expiry risks or delivery disruptions in the loaded data. No immediate action is required.',
    };
  }

  const parts: string[] = [];
  if (understocked) parts.push(plural(understocked, 'stock shortage'));
  if (overstocked) parts.push(plural(overstocked, 'overstocking issue'));
  if (nearExpiration) parts.push(`${plural(nearExpiration, 'product')} near expiration`);
  if (routesAtRisk) parts.push(plural(routesAtRisk, 'potential delivery disruption'));
  let text = `Today’s analysis identified ${parts.length ? listJoin(parts) : 'no inventory issues'}`;
  text += activeAlerts ? `, linked to ${plural(activeAlerts, 'active simulated air raid alert')} affecting ${plural(disruptedSuppliers, 'supplier')}.` : '.';
  const combined = recs.filter((r) => r.type === 'SUPPLY_DISRUPTION').length;
  if (combined) text += ` ${plural(combined, 'product')} combine${combined === 1 ? 's' : ''} low stock with a supplier disruption.`;
  if (focusItems.length) text += ` Immediate attention is recommended for ${listJoin(focusItems)}.`;
  else if (byPriority.HIGH) text += ` ${plural(byPriority.HIGH, 'high-priority item')} should be reviewed today.`;
  return { understocked, overstocked, nearExpiration, activeAlerts, routesAtRisk, disruptedSuppliers, byPriority, focusItems, text };
}

/** Entry point: run every rule against the input datasets. Pure function – no side effects. */
export function runRuleEngine(input: AnalysisInput): EngineOutput {
  const productAssessments = assessProducts(input.products, input.referenceDate);
  const routeAssessments = assessRoutes(input.routes, input.alerts);
  const supplierImpacts = assessSuppliers(input.suppliers, input.routes, input.alerts, routeAssessments);
  const ctx: Ctx = {
    input,
    products: new Map(input.products.map((p) => [p.id, p])),
    suppliers: new Map(input.suppliers.map((s) => [s.id, s])),
    routes: new Map(input.routes.map((r) => [r.id, r])),
    alerts: new Map(input.alerts.map((a) => [a.id, a])),
    productAssessments,
    routeAssessments,
    supplierImpacts,
  };
  const recommendations = sortRecommendations([
    ...understockRules(ctx),
    ...routeRules(ctx),
    ...safetyRules(ctx),
    ...expiryRules(ctx),
    ...overstockRules(ctx),
  ]);
  return {
    generatedAt: new Date().toISOString(),
    referenceDate: input.referenceDate,
    recommendations,
    summary: buildSummary(ctx, recommendations),
    noActionRequired: recommendations.length === 0,
  };
}
