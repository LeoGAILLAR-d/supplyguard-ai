export type Priority = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
export type Category = 'INVENTORY' | 'DELIVERY' | 'SUPPLIER' | 'SAFETY';
export type RecommendationStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED';

export type RecommendationType =
  | 'UNDERSTOCK'
  | 'SUPPLY_DISRUPTION'
  | 'OVERSTOCK'
  | 'EXPIRY'
  | 'ROUTE_DISRUPTION'
  | 'SAFETY_REVIEW';

export type EvidenceSource = 'inventory.csv' | 'suppliers.csv' | 'delivery_routes.csv' | 'air_alerts.csv' | 'derived';

/** A single dataset value that triggered or supports a recommendation (Rule 8). */
export interface Evidence {
  source: EvidenceSource;
  recordId: string;
  field: string;
  value: string;
  note?: string;
}

/** One concrete course of action. The first option is the primary suggestion; others are alternatives. */
export interface RecommendationOption {
  optionId: string;
  title: string;
  action: string;
  reason: string;
  evidence: Evidence[];
}

export interface RelatedEntities {
  productIds: string[];
  supplierIds: string[];
  routeIds: string[];
  alertIds: string[];
}

export interface Recommendation {
  /** Deterministic id (e.g. "SUPPLY_DISRUPTION:P001") so manager decisions survive re-analysis. */
  id: string;
  type: RecommendationType;
  ruleIds: string[];
  priority: Priority;
  category: Category;
  problem: string;
  additionalRisks: string[];
  evidence: Evidence[];
  options: RecommendationOption[];
  related: RelatedEntities;
  /** 0–100, deterministic, used to order recommendations within the same priority. */
  riskScore: number;
  riskFactors: string[];
}

export interface AnalysisSummary {
  understocked: number;
  overstocked: number;
  nearExpiration: number;
  activeAlerts: number;
  routesAtRisk: number;
  disruptedSuppliers: number;
  byPriority: Record<Priority, number>;
  focusItems: string[];
  text: string;
}

export interface AnalysisResult {
  providerId: string;
  providerName: string;
  generatedAt: string;
  referenceDate: string;
  recommendations: Recommendation[];
  summary: AnalysisSummary;
  noActionRequired: boolean;
}

export interface RecommendationDecision {
  key: string;
  status: Exclude<RecommendationStatus, 'PENDING'>;
  reason?: string;
  decidedAt: string;
  snapshot: { recommendation: Recommendation; optionIndex: number };
}

/** A recommendation option as rendered on a card. */
export interface RecommendationView {
  key: string;
  recommendation: Recommendation;
  option: RecommendationOption;
  optionIndex: number;
  isAlternative: boolean;
  status: RecommendationStatus;
  decision?: RecommendationDecision;
  /** False when a decided recommendation is no longer produced by the latest analysis. */
  stillDetected: boolean;
}
