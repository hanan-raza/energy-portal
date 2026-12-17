# energy-portal

> React + TypeScript frontend with an ASP.NET Core backend-for-frontend integrating all four portfolio services into one energy management portal.

![CI](https://github.com/hanan-raza/energy-portal/actions/workflows/ci.yml/badge.svg)

> **Status: in development.** Built so far:
> - **Frontend scaffold:** React 19, TypeScript, Vite, React Router, React Query, Recharts and Tailwind CSS, with an app shell and an overview page.
> - **Backend-for-frontend:** typed clients for the three services, a `/health` endpoint that checks each of them, and the SignalR hub.
> - **Customers:** a customer table and a page per customer with its contracts, read from energy-billing-engine through the BFF (`/bff/customers`, `/bff/customers/{id}/contracts`).
>
> The other pages and the live stream follow. The sections below describe the target.

---

## Problem

Energy suppliers and grid operators need a single interface to monitor consumption, manage contracts, review invoices, and handle market communication messages. Data lives across several backend services — meter readings, billing, EDIFACT messages — and must be presented coherently with live updates and actionable insights.

This portal connects the three backend services into a unified React frontend, adding a SignalR-powered live meter stream, an ML.NET consumption forecast with confidence bands, and a tariff advisor that compares fixed vs. dynamic pricing for each customer.

---

## Features

- Pages: customers & contracts, consumption charts (daily/monthly), load profile heat-map (day × hour), invoices with "explain my bill" tree, EDIFACT message inbox
- Live updates via SignalR (simulated smart meter stream)
- Consumption forecast with ML.NET SSA time series + confidence band
- CO₂ estimate per month using a synthetic grid emission factor
- Tariff advisor: fixed vs. dynamic tariff comparison via `energy-billing-engine`
- One `docker compose up` starts the full system (all services + databases + frontend)

---

## Innovation

_TODO: expand after implementation_

---

## Architecture

```mermaid
graph TD
    subgraph Frontend
        A[React + TypeScript Vite]
    end
    subgraph BFF
        B[EnergyPortal.Api ASP.NET Core]
        C[SignalR Hub]
        D[ForecastService ML.NET]
    end
    subgraph Services
        E[meter-data-service]
        F[edifact-energy-parser]
        G[energy-billing-engine]
    end
    A --> B
    A --> C
    B --> E
    B --> F
    B --> G
    D --> B
```

---

## Quick Start

```bash
docker compose up
```

Then open `http://localhost:3000`. The full stack in compose is planned; for now, run the parts on their own.

Backend-for-frontend (http://localhost:5267):

```bash
dotnet run --project src/EnergyPortal.Api
curl http://localhost:5267/health
```

The service URLs are in `appsettings.json` under `Services` and point to each service's local `dotnet run` port. In Docker they are overridden by environment variables (`Services__MeterData`, `Services__EdifactParser`, `Services__BillingEngine`). A missing URL stops the start-up.

`/health` lists every backend service with its status and what it answered:

```json
{
  "status": "Degraded", "totalDurationMs": 3010.9,
  "upstreams": [
    { "name": "energy-billing-engine", "status": "Healthy", "description": "Reachable: HTTP 404 in 25 ms", "durationMs": 26.4 },
    { "name": "edifact-energy-parser", "status": "Degraded", "description": "A timeout occurred while running check.", "durationMs": 3007.1 },
    { "name": "meter-data-service", "status": "Degraded", "description": "A timeout occurred while running check.", "durationMs": 3007.3 }
  ]
}
```

BFF endpoints for the pages:

| Method | Path | What it does |
|--------|------|--------------|
| `GET` | `/bff/customers` | Customer table: name, customer number, market locations (MaLo-IDs), active and total contracts |
| `GET` | `/bff/customers/{id}/contracts` | One customer and its contracts (start and end of supply, today's tariff and type, active), from two billing calls made in parallel. 404 if the customer is unknown |
| `GET` | `/health` | Status of each backend service |

If a backend service is down or answers with an error, the BFF answers **502** with problem details naming the service. So the page can tell "this customer does not exist" (404) from "the billing engine is down" (502).

Frontend (Node 24). The dev server forwards `/bff`, `/health` and `/hubs` (including WebSockets) to the backend-for-frontend:

```bash
cd frontend
npm ci
npm run dev    # http://localhost:5173
```

See [frontend/README.md](frontend/README.md) for the libraries and scripts.

---

## Domain Glossary

| German | English | Explanation |
|--------|---------|-------------|
| Verbrauchsübersicht | Consumption overview | Dashboard showing energy use over time |
| Lastgangkurve | Load profile chart | Time-series visualization of 15-min interval values |
| Jahresübersicht | Annual overview | Monthly breakdown of consumption for a full year |
| CO₂-Emissionsfaktor | CO₂ emission factor | kgCO₂/kWh figure for the grid mix in a given period |
| Prognose | Forecast | Predicted future consumption based on historical patterns |

---

## Testing

```bash
# Backend
dotnet test

# Frontend
cd frontend
npm run type-check   # TypeScript
npm run lint         # oxlint
npm test             # Vitest + Testing Library
npm run build        # production bundle in dist/
```

Backend tests (no services or Docker needed):
- **Health check per service:** any answer below 500 (including 404 on the root path) is healthy. 500/503 and "connection refused" give the failure status, with the reason in the description. The ping goes to the service's configured base address.
- **`/health` through the real API (`WebApplicationFactory`, the three services replaced by stub HTTP handlers):**
  - All up gives `Healthy` with one entry per service.
  - One service down gives `Degraded`, still HTTP 200, and names the service that failed.
  - A 500 from a service counts as down.
  - Each service is called at its own configured URL.
- **SignalR:** the live meter hub accepts SignalR negotiation.
- **Billing client:** reads the billing engine's JSON, including dates and an open end. An unknown customer is `null`, not an error. A 404 on the list, a 500, an unreachable service, or a body of the wrong shape all become an `UpstreamException`.
- **Customer endpoints:**
  - The list passes the rows through.
  - The detail combines customer and contracts, and leaves out VAT and technical keys the page doesn't show.
  - An unknown customer gives 404.
  - A billing engine that is down gives 502 `application/problem+json` naming the service, on both endpoints.

Frontend tests (`fetch` stubbed, real router and React Query):
- **Customer table:** shows a loading state, then rows with the link, market locations and "2 of 3" active contracts.
- **Customer table, failure:** a 502 shows "A backend service is unavailable" with the cause, and "Try again" loads the data. An empty list says so.
- **Contract page:** start and end dates as "1 Apr 2031", "Open-ended", tariff type and status. A 404 shows "Customer not found" instead of an error, and a 500 without a body is still an error.
- **Dates:** the API's calendar days print the same in every browser time zone.

CI runs the backend build and tests, and a separate frontend job (`npm ci`, type-check, lint, test, build) on every push.

---

## Design Decisions

See `docs/adr/` for Architecture Decision Records.

---

## Roadmap / Next Steps

- A dedicated `/health` endpoint in each backend service, so the portal checks readiness (database reachable) instead of "the process answers HTTP"
- Accessibility audit (WCAG 2.1 AA)
- Dark mode
- Export consumption data as CSV

---

## Kurzfassung auf Deutsch

Das Energy Portal verbindet alle drei Backend-Services zu einer einheitlichen React-Oberfläche. Kunden und Verträge, Lastgangvisualisierungen, Rechnungen mit vollständigem Berechnungsbaum und ein EDIFACT-Posteingang sind auf dedizierten Seiten verfügbar. Ein SignalR-Hub liefert simulierte Echtzeit-Zählerdaten direkt in den Browser. Eine ML.NET-SSA-Zeitreihenprognose zeigt den voraussichtlichen Verbrauch der nächsten Tage mit Konfidenzband. Ein CO₂-Schätzer berechnet monatliche Emissionen auf Basis synthetischer Netzemissionsfaktoren. Der Tarifberater vergleicht Fest- und Dynamiktarif und zeigt das Einsparpotenzial je Kunde. Mit einem einzigen `docker compose up` starten alle Services, Datenbanken und das Frontend.
