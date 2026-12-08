# SupplyGuard AI

**Intelligent Supermarket Operations & Risk Management** – a presentation prototype for a supermarket in Kyiv, Ukraine.

The app combines supermarket inventory data with **simulated** air raid alerts to spot supply-chain risks (shortages, overstock, expiring stock, disrupted suppliers and delivery routes). It then generates evidence-backed recommendations that the store manager can accept, reject or ask alternatives for.

> **Disclaimer:** This application is a demonstration prototype. All inventory, supplier, delivery and air raid alert information is simulated. No real orders, deliveries or safety decisions are executed. The "AI" is a deterministic rule-based engine. No language model or external API is used.

## Screenshots

![Dashboard](docs/dashboard.jpg)

| AI recommendations | Air raid alerts |
|---|---|
| ![Recommendations](docs/recommendations.jpg) | ![Air raid alerts](docs/air-raid-alerts.jpg) |

## Running locally

Requires Node.js 18+ (developed with Node 24 LTS).

```bash
npm install
npm run dev
```

Open http://localhost:5173.

Other scripts:

| Command | Purpose |
|---|---|
| `npm run typecheck` | TypeScript checks |
| `npm run build` | Type-check and production build into `dist/` |
| `npm run preview` | Serve the production build |

No API keys, backend server or authentication are needed.

## Demo walkthrough

1. **Dashboard** shows the KPIs (all calculated from the CSVs), the AI daily summary, operational alerts and the stock chart. Click **Run AI Analysis** to watch the 5-step analysis sequence.
2. **AI Recommendations** opens with *Alternative Supplier Recommended – Bananas* at the top. From there:
   - **Accept** asks for confirmation, then moves the card to *Accepted*. Any sibling options are marked as superseded.
   - **Reject** takes an optional reason.
   - **Request Alternative** adds the next option derived from the data (e.g. a bridging order).
   - **View Details** shows the full evidence table, the rules applied and the risk-score factors.
3. **Inventory**: edit the banana stock (pencil icon) to 65. The status, dashboard and recommendations update immediately.
4. **Air Raid Alerts**: switch on alert **A004**. Supplier B's route R02 becomes *At risk*. Re-run the analysis and the banana/tomato recommendations change to "No Alternative Available", because the only alternative supplier is now disrupted too.
5. **Delivery Routes**: route R06 is *Blocked* and R06B is *Alternative available*. Accept or reject the alternative.
6. **Settings**: upload replacement CSVs, reload datasets, switch the expiry reference date, or **Reset demo data**.

All decisions and edits persist in `localStorage` until you reset.

## Project structure

```
public/data/                 Mock datasets (interconnected)
  inventory.csv              30 products
  suppliers.csv              7 suppliers (with alternative product coverage)
  delivery_routes.csv        8 routes incl. one backup route (schematic waypoints)
  air_alerts.csv             5 simulated alerts with schematic danger zones
src/
  config.ts                  App constants, dataset paths, defaults
  types/                     Typed data models (inventory, suppliers, routes, alerts, recommendations)
  services/
    csvService.ts            1. Data loading: fetch + PapaParse + validation → typed objects
    inventoryAnalysis.ts     2. Stock level & expiry assessment
    routeAnalysis.ts         2. Route/zone intersection, route statuses, supplier impact
    analysisEngine.ts        3. Rule engine (R1–R8) → structured recommendations
    recommendationService.ts 3. Decisions/alternatives → UI cards
    providers/               AnalysisProvider interface + RuleBasedAnalysisProvider
  context/                   App state (AppDataContext), toasts, confirm dialogs
  components/                4. UI: layout, ui primitives, feature components
  pages/                     Dashboard, Recommendations, Inventory, AirRaidAlerts, DeliveryRoutes, Settings
```

## Analysis rules

| Rule | Logic |
|---|---|
| R1 Understocking | `current < minimum` → restock; CRITICAL below 50% of minimum, otherwise HIGH |
| R2 Overstocking | `current > maximum` → postpone/reduce orders (MEDIUM if >20% over, else LOW) |
| R3 Expiration | ≤ 3 days → prioritise sale (HIGH); ≤ 7 days → warning (MEDIUM) |
| R4 Supplier disruption | supplier tied to an ACTIVE alert + understocked product → alternative supplier, but only if one exists in `suppliers.csv` |
| R5 Route disruption | route crosses an active zone (or is listed in the alert) → BLOCKED (HIGH severity) / AT RISK; suggests `alternative_route_id` if it is unaffected, otherwise says none is available |
| R6 Combined analysis | low stock + supplier/route disruption raises priority one level |
| R7 No noise | normal products generate nothing; if nothing is found, "No immediate action is required" |
| R8 Evidence | every recommendation lists the CSV fields/values (and calculated values) that triggered it |

Route exposure is calculated geometrically on a **schematic** map plane (point-to-polyline distance against each alert's zone radius). No real road routing or geography is involved.

## Future LLM integration

`src/services/providers/AnalysisProvider.ts` defines the `AnalysisProvider` interface. The current implementation is `RuleBasedAnalysisProvider`. A future `LLMAnalysisProvider` would:

1. run the rule engine to get structured, evidence-backed findings;
2. send them to a **backend** endpoint that calls the LLM API (keys stay on the server, never in this bundle);
3. map the response back into `AnalysisResult`, keeping the rule-engine evidence attached.

Register it in `src/services/providers/index.ts`. No UI changes are needed. No fake API connection is included.

## CSV format

Uploaded replacement files must use the same headers as the files in `public/data/`. Rows without an ID are skipped. Invalid numbers or dates fall back to safe defaults and are listed as warnings in Settings. A file missing required columns is rejected.
