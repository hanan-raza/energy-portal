# energy-portal

> React + TypeScript frontend with an ASP.NET Core backend-for-frontend integrating all four portfolio services into one energy management portal.

![CI](https://github.com/hanan-raza/energy-portal/actions/workflows/ci.yml/badge.svg)

> **Status: complete** (the fourth of four portfolio projects). What it does:
> - **Frontend scaffold:** React 19, TypeScript, Vite, React Router, React Query, Recharts and Tailwind CSS, with an app shell and an overview page.
> - **Backend-for-frontend:** typed clients for the three services, a `/health` endpoint that checks each of them, and the SignalR hub.
> - **Customers:** a customer table and a page per customer with its contracts, read from energy-billing-engine through the BFF (`/bff/customers`, `/bff/customers/{id}/contracts`).
> - **Consumption charts:** per market location, a bar chart of daily energy for a month and a line chart of monthly totals for a year, with a summary card. Read from meter-data-service through the BFF (`/bff/market-locations/{malo}/consumption`).
> - **Load profile heat-map:** every 15-minute value of a month as a days × hours grid, coloured on a diverging scale around the month's median hour, with a tooltip per hour (`/bff/market-locations/{malo}/load-profile`).
> - **Invoices:** a customer's invoices and credit notes, and an invoice page with its lines, a PDF download and the "explain my bill" calculation tree as a collapsible recursive component. Read from energy-billing-engine through the BFF (`/bff/customers/{id}/invoices`, `/bff/invoices/{id}`, `/explain`, `/pdf`).
> - **EDIFACT inbox:** received MSCONS/UTILMD messages with type, sender and state, a message page with the raw segments next to their plain-language explanation, and an upload. Through the BFF from edifact-energy-parser (`/bff/messages`).
> - **Live meter:** a simulated household smart meter. A background service pushes the next 15-minute value over SignalR every 5 s; the page draws the last 24 hours as a line chart, shows a "Reconnecting…" banner when the connection drops and fills the gap from the hub once it is back (`/hubs/live-meter`).
> - **Consumption forecast:** an ML.NET SSA model trained on the last 13 weeks of complete days forecasts the next 7 days with a 95 % band, drawn as a dashed line and shaded band over the daily chart, with a card naming what it was trained on (`/bff/market-locations/{malo}/forecast`).
> - **CO₂ estimate:** monthly kg CO₂ per market location from meter data × a **synthetic**, configurable grid emission factor per month, as a bar chart with the annual total in a summary card and a note on every view that the factors are not official data. For a PV feed-in location the figure is CO₂ avoided (`/bff/market-locations/{malo}/co2`).
> - **Tariff advisor:** per customer and month (or year so far), the fixed-tariff total next to what the dynamic tariff would have cost, both priced by energy-billing-engine from the measured 15-minute values, with the verdict in one sentence ("Dynamic tariff would have saved you €14.23 this period" or "Fixed tariff protected you from €6.45 extra cost this period") and a table per contract (`/bff/customers/{id}/tariff-advice`).
>
> - **One `docker compose up --build`:** the four services, PostgreSQL, SQL Server and the frontend (served by nginx), built from the four repositories' source. See [Quick Start](#quick-start).

---

## Portfolio Overview

This repo is one of four that together model a supplier's back office for the German electricity market:

| Repo | What it does |
|------|--------------|
| [meter-data-service](https://github.com/hanan-raza/meter-data-service) | Meter data management: 15-minute values, CSV import with validation, gap filling (Ersatzwertbildung), aggregation and ML.NET anomaly detection. ASP.NET Core, PostgreSQL. |
| [edifact-energy-parser](https://github.com/hanan-raza/edifact-energy-parser) | Market communication: an F# + FParsec parser for MSCONS and UTILMD, composable validation, round-trip serialisation, a message workflow, an APERAK-style response generator, and MSCONS import into meter-data-service. |
| [energy-billing-engine](https://github.com/hanan-raza/energy-billing-engine) | Billing: contracts, tariffs, network fees, levies and VAT, pro-rata periods, "explain my bill" calculation trees, QuestPDF invoices, Storno and fixed vs dynamic tariff comparison. SQL Server and Oracle. |
| [energy-portal](https://github.com/hanan-raza/energy-portal) (this repo) | The portal: React + TypeScript frontend and an ASP.NET Core backend-for-frontend over the three services, with a SignalR live meter, an ML.NET forecast, a CO₂ estimate and a tariff advisor. |

Start everything (all four services, both databases and the frontend) with the four repos cloned side by side:

```bash
git clone https://github.com/hanan-raza/meter-data-service
git clone https://github.com/hanan-raza/edifact-energy-parser
git clone https://github.com/hanan-raza/energy-billing-engine
git clone https://github.com/hanan-raza/energy-portal
cd energy-portal && docker compose up --build
```

Then open http://localhost:3000.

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
- Sign-in with Keycloak (OpenID Connect): staff see every customer and the EDIFACT inbox, a customer sees only their own contracts, invoices and consumption
- One `docker compose up` starts the full system (all services + databases + Keycloak + frontend)

---

## Screenshots

Taken from the full Docker Compose stack, at 1280 px. The meter values and spot prices are synthetic.

| | |
|---|---|
| ![Customers](docs/screenshots/customers.png) Customers and their market locations | ![Tariff advisor](docs/screenshots/tariff-advisor.png) Tariff advisor: fixed against dynamic for a month |
| ![Daily consumption with forecast](docs/screenshots/consumption-forecast.png) Daily consumption with the 7-day ML.NET SSA forecast | ![Load profile heat-map](docs/screenshots/load-profile-heatmap.png) Load profile heat-map, days × hours around the month's median |
| ![Invoice with explain tree](docs/screenshots/invoice-explain.png) Invoice with the "explain my bill" calculation tree | ![CO₂ estimate](docs/screenshots/co2-estimate.png) Monthly CO₂ estimate from synthetic grid factors |
| ![EDIFACT inbox](docs/screenshots/edifact-inbox.png) EDIFACT inbox with processed and rejected messages | ![EDIFACT message](docs/screenshots/edifact-message.png) An MSCONS message explained segment by segment |
| ![Live meter](docs/screenshots/live-meter.png) Live meter over SignalR | |

---

## Innovation

- **One BFF over three services.** The browser talks to one origin. The BFF validates input itself (a typo is a 400, not a 502), calls the services in parallel where a page needs several, and turns a service failure into a 502 that names the service, so a page can tell "not found" from "the billing engine is down".
- **German calendar days, decided once.** The services answer in `+01:00`/`+02:00` timestamps; the BFF turns them into German calendar days and local hours. The browser needs no time-zone rules, and the 23- and 25-hour days come out right in every chart and in the heat-map.
- **A live stream that survives a reconnect.** Every SignalR reading carries a gap-free sequence number. After a dropped connection the page asks the hub for the last day and fills the gap, so the chart has no hole and no duplicates.
- **A forecast with a measured training window.** ML.NET SSA trains on the last 13 weeks of complete days. That window was chosen by a backtest, not by taste ([ADR 001](docs/adr/001-forecast-training-window.md)), and the 95 % band is drawn so the uncertainty is visible.
- **A tariff advisor priced by the billing engine.** Fixed and dynamic totals come from the same pricing code that writes the invoices, over the customer's measured 15-minute values. The advisor only states the result and calls a difference under 3 % small instead of urging a switch.
- **Sign-in without a token in the browser.** The BFF runs the OpenID Connect code flow with Keycloak and gives the browser only an `HttpOnly` session cookie, so no script on the page can steal a token. The BFF, not the UI, decides what a customer may read: another customer's key, market location or invoice answers the same 404 as one that does not exist ([ADR 002](docs/adr/002-sign-in-through-the-bff.md)).
- **Accessibility checked in every page test.** axe runs in the component tests of every page; the heat-map, tables and calculation tree work from the keyboard.

---

## Architecture

```mermaid
graph TD
    A["Browser: React + TypeScript"] -->|"/, /assets"| N[nginx]
    N -->|"/bff, /health"| B
    N -->|"/hubs (WebSocket)"| C
    A -->|sign-in page| K[Keycloak]
    subgraph BFF [EnergyPortal.Api]
        X[Session cookie + role and own-data checks]
        X --> B
        X --> C
        B[Controllers + typed HttpClients]
        C[SignalR live meter hub]
        D[ML.NET SSA forecast]
        B --> D
    end
    B --> E[meter-data-service]
    B --> F[edifact-energy-parser]
    B --> G[energy-billing-engine]
    F -->|MSCONS import| E
    G -->|15-minute values| E
    E --> P[(PostgreSQL)]
    G --> S[(SQL Server)]
    X -->|code + PKCE, token exchange| K
```

The browser only knows one origin. In Docker, nginx serves the built frontend and forwards `/bff`, `/health` and the SignalR WebSocket to the BFF; in development Vite's proxy does the same. The BFF owns no data: it composes the three services' APIs into one view per page, and the forecast trains on meter values the BFF reads from meter-data-service. The billing engine reads 15-minute values from meter-data-service for interval billing and the tariff comparison, and the parser pushes imported MSCONS values there.

Every request passes the sign-in check first. `GET /bff/auth/login` sends the browser to Keycloak's sign-in page; Keycloak sends it back to `/bff/auth/callback` with a code, which the BFF exchanges for tokens over the Docker network. The BFF keeps the user's name, role and customer key in an encrypted `HttpOnly` cookie and drops the access token. API calls without that cookie get 401 (never a redirect), and the React app shows its sign-in page.

---

## Quick Start

Run it from `energy-portal` with the four repositories cloned side by side (the compose file builds `../meter-data-service`, `../edifact-energy-parser` and `../energy-billing-engine` from source):

```bash
docker compose up --build
```

The first build takes a few minutes. Then:

| URL | What |
|-----|------|
| http://localhost:3000 | The portal (nginx: the built frontend, and `/bff`, `/health` and the SignalR WebSocket forwarded to the BFF) |
| http://localhost:3000/health | Whether the BFF reaches the three services |
| http://localhost:5000 | meter-data-service (import CSV files here) |
| http://localhost:5001 | edifact-energy-parser |
| http://localhost:5002 | energy-billing-engine |
| http://localhost:5003 | The BFF directly |
| http://localhost:8180 | Keycloak (admin console: `admin` / `admin`) |

Sign in at http://localhost:3000 with one of the demo users from `keycloak/energy-portal-realm.json`:

| User / password | Role | Sees |
|-----------------|------|------|
| `staff` / `staff` | staff | Overview, every customer, the EDIFACT inbox, the live meter |
| `erika` / `erika` | customer | Her own account, invoices, consumption, CO₂ and tariff advice (linked by the `customer_id` attribute; create the billing customer with that key to see data) |
| `max` / `max` | customer | Nothing yet: his `customer_id` has no billing customer, so the page says there is no contract |

To link another login to a customer, set its `customer_id` attribute to the billing engine's customer key in the Keycloak admin console (realm `energy-portal`, Users).

The databases have no host ports, so the stack runs next to each repo's own dev database containers. meter-data-service and the billing engine create their schema on start-up (`Database__MigrateOnStartup`), and meter-data-service creates the three sample market locations. The rest starts empty:

- **Meter values:** upload an MSCONS file on the Messages page (for example `../edifact-energy-parser/docs/samples/mscons_example.edi`), which the parser forwards to meter-data-service, or import a CSV file at http://localhost:5000/api/import as in the meter-data-service README.
- **Customers, contracts and tariffs:** the billing engine has no API to create them; they are rows in its SQL Server database.
- **Tariff advisor:** set `DYNAMIC_TARIFF_ID` to the key of a dynamic tariff in the billing database (`DYNAMIC_TARIFF_ID=… docker compose up`). Without it the advisor page says that no dynamic tariff is configured.

The ML.NET forecast needs Intel's OpenMP runtime on Linux; the BFF image installs LLVM's compatible `libomp` for it, so the image is x64 only.

### Running the parts on their own

Backend-for-frontend (http://localhost:5267):

```bash
dotnet run --project src/EnergyPortal.Api
curl http://localhost:5267/health
```

The service URLs are in `appsettings.json` under `Services` and point to each service's local `dotnet run` port. In Docker they are overridden by environment variables (`Services__MeterData`, `Services__EdifactParser`, `Services__BillingEngine`). A missing URL stops the start-up.

Sign-in needs Keycloak: `docker compose up keycloak` starts it on port 8180 with the demo realm. `appsettings.json` points `Authentication:Authority` there, and `appsettings.Development.json` holds the demo client secret; outside Development a missing `Authentication__ClientSecret` stops the start-up. With `npm run dev` the portal is at http://localhost:5173, whose callback Keycloak also accepts.

| Method | Path | What it does |
|--------|------|--------------|
| `GET` | `/bff/auth/login?returnUrl=/path` | Redirects to Keycloak's sign-in page; afterwards back to the path (only paths inside the portal) |
| `GET` | `/bff/auth/callback` | Keycloak's way back with the code; sets the session cookie |
| `POST` | `/bff/auth/logout` | Ends the session in the BFF and in Keycloak, then back to `/` |
| `GET` | `/bff/auth/me` | Name, role (`staff` or `customer`) and customer key of the signed-in user; 401 without a session |

Every other `/bff` endpoint and the live meter hub need a session (401 without one). `/bff/customers` and the message endpoints are for staff only (403 for a customer); the customer, invoice and market-location endpoints answer a customer only for their own data and 404 for anything else. `/health` and `/openapi` are open.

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
| `GET` | `/bff/market-locations/{malo}/consumption?granularity=daily&from=&to=` | Energy per German calendar day (`daily`) or month (`monthly`) for up to 366 days, the total, and how complete and how measured the data is. 404 if meter-data-service doesn't know the market location |
| `GET` | `/bff/market-locations/{malo}/load-profile?from=&to=` | Every stored 15-minute value for up to 31 days, each with its German calendar day, local hour and minute, UTC offset (`+01:00`/`+02:00`) and status. On the fall-back day, 02:00 appears twice, told apart by the offset |
| `GET` | `/bff/customers/{id}/invoices` | One customer and their invoices and credit notes, newest billing period first: number, contract, type, status, invoice date, period and gross total. 404 if the customer is unknown |
| `GET` | `/bff/invoices/{id}` | One invoice with net, VAT and gross totals and its lines (quantity, unit, unit price, amount) |
| `GET` | `/bff/invoices/{id}/explain` | The "explain my bill" tree: each amount with its formula and the values it came from, down to prices, days and readings. **409** if the invoice was created before trees were recorded |
| `GET` | `/bff/invoices/{id}/pdf` | The invoice PDF as a download (`R-….pdf`). **409** if the invoice cannot be printed yet |
| `GET` | `/bff/messages?take=100` | The EDIFACT inbox, newest first: arrival time (UTC), state, message types, sender and control reference (read from UNB/UNH, so a rejected UTILMD still shows as UTILMD), number of errors |
| `GET` | `/bff/messages/{id}` | One message from three parser calls: state, history and rejection reasons, the raw text, and its segment-by-segment explanation. Text that is not EDIFACT comes back with `segments: null` and the reason in `explanationError`, not as an error |
| `POST` | `/bff/messages` | Upload an EDIFACT file (`text/plain`, max 10 MB). The bytes and charset go to the parser unchanged, so an ISO 8859-1 UNOC file is decoded correctly. **201** with the new ID and state; a rejected message is a result (`state: Rejected` with `errors`), not an error. 400 for an empty or undecodable file |
| `GET` | `/health` | Status of each backend service |
| `GET` | `/bff/market-locations/{malo}/forecast?days=7` | Daily forecast (1–31 days) for the days after the last **complete** day of history, each with a lower and upper bound (95 %). Trained with ML.NET SSA on the last 91 complete days (gaps interpolated and counted in `filledDays`); results cached for an hour; the dev launch profile trains the two demo locations at start-up (`Forecast:WarmUp`). **422** with fewer than 31 complete days in the last 119 |
| `GET` | `/bff/market-locations/{malo}/co2?from=&to=` | Monthly CO₂ for up to 366 days: per month the energy, the grid factor (g/kWh) applied, kg CO₂ (two decimals) and completeness, plus totals and `factorSource`. The factors are **synthetic** and set in `Co2:MonthlyFactors` (12 values, January first; anything else stops the start-up). For a `Generation` location the figure is CO₂ avoided |
| `GET` | `/bff/customers/{id}/tariff-advice?periodStart=&periodEnd=` | Fixed versus dynamic tariff over up to 366 days, from the billing engine's tariff comparison: gross totals, `cheaper` (`Fixed`, `Dynamic` or `Neither`), the `difference` (never negative) and its percentage of the fixed total, in total and per contract. The dynamic tariff is the one in `TariffAdvisor:DynamicTariffId` (the dev launch profile sets it); without it the endpoint answers **503** and names the setting. **422** with the billing engine's reason when it cannot compare (no contract supplies, values missing) |
| SignalR | `/hubs/live-meter` | Live meter stream. The server calls `Reading(reading)` on every client once per `LiveMeter:Interval` (default `00:00:05`); a client calls `GetRecent()` for the last 96 readings (one day) on connect and after each reconnect. Each reading has a gap-free `sequence`, its interval in German time (`+01:00`/`+02:00`) and `energyKwh` |

If a backend service is down or answers with an error, the BFF answers **502** with problem details naming the service. So the page can tell "this customer does not exist" (404) from "the billing engine is down" (502).

The BFF checks request input itself (MaLo-ID check digit, granularity, date order, period length) and answers **400** without calling the service. A typo is the browser's mistake, so it shouldn't come back as a 502.

Each chart point carries the **German calendar day** its bucket starts on (`"2031-03-30"`), worked out in the BFF from the service's `+01:00`/`+02:00` timestamps. The browser only ever sees calendar days and needs no time-zone rules.

```bash
curl "http://localhost:5267/bff/market-locations/51238696781/consumption?granularity=monthly&from=2026-01-01&to=2026-12-31"
# {"marketLocationId":"51238696781","direction":"Consumption","granularity":"monthly","from":"2026-01-01","to":"2026-12-31",
#  "totalKwh":...,"completenessPercent":...,"measuredPercent":...,
#  "points":[{"day":"2026-01-01","energyKwh":...,"completenessPercent":100}, ..., {"day":"2026-12-01",...,"completenessPercent":51.61}]}
```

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
| Marktlokation (MaLo) | Market location | The point energy is billed for; its 11-digit ID ends in a check digit |
| Einspeisung | Feed-in | Energy a generation location (e.g. a PV plant) delivers to the grid; charted as "Feed-in" |
| Ersatzwert | Substitute value | A value filled in for a missing or rejected reading; the summary card shows how much of the period was measured |
| CO₂-Emissionsfaktor | CO₂ emission factor | g CO₂ per kWh of the grid mix in a given month. Synthetic in this portal; for feed-in, the CO₂ the grid avoided is estimated with the same average factor |
| Festpreistarif | Fixed tariff | The same energy price per kWh at every hour (time-of-use bands such as a night rate aside) |
| Dynamischer Stromtarif | Dynamic tariff | Energy priced at each hour's day-ahead spot price plus a markup; suppliers must offer one (§41a EnWG). Spot prices are synthetic in this portfolio |
| Tarifberater | Tariff advisor | Prices a past period on both tariffs from the customer's own 15-minute values and says which was cheaper |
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

- **Sign-in (real cookie and OpenID Connect set-up, provider metadata given in the test):** an API call without a session is 401 problem JSON, not a redirect. Login redirects to the provider's authorize endpoint with the client ID, the code flow, PKCE (S256), no `form_post`, the callback under `/bff/`, and `SameSite=Lax` correlation cookies. Logout goes to the provider's end-session endpoint and back through `/bff/auth/signed-out`. Only paths inside the portal are accepted as the way back (`//evil.example`, `/\evil.example` and absolute URLs become `/`). A missing client secret stops the start-up.
- **Roles and own data (test sign-in scheme, a header picks the user):** no session is 401 on data, the inbox and `me`; a user without a role 403. A customer gets 403 on the customer list and the inbox without a service call, 200 on their own contracts, invoices, invoice PDF and market locations, and the same 404 as an unknown key for another customer's contracts, invoices, tariff advice, market locations and invoices, again without asking the service. A customer login without a customer key sees nothing. Staff see everything. `me` returns name, role and customer key; `/health` needs no sign-in.
- **Health check per service:** any answer below 500 (including 404 on the root path) is healthy. 500/503 and "connection refused" give the failure status, with the reason in the description. The ping goes to the service's configured base address.
- **`/health` through the real API (`WebApplicationFactory`, the three services replaced by stub HTTP handlers):**
  - All up gives `Healthy` with one entry per service.
  - One service down gives `Degraded`, still HTTP 200, and names the service that failed.
  - A 500 from a service counts as down.
  - Each service is called at its own configured URL.
- **Forecast (ML.NET SSA):**
  - The weekly rhythm is learned: on a 10 kWh weekday / 12 kWh weekend series the forecast weekend is 1.5–2.5 kWh higher.
  - Every value lies inside its band, the band is wider for a noisy history, the same history gives the same forecast, only the last 13 weeks count, nothing is negative (PV in winter) and values are at watt-hour resolution. Under 31 days is refused.
  - History: days are put in calendar order; missing or partly stored days inside are interpolated and counted; incomplete days at either end are dropped, so the forecast starts after the last complete day; gaps outside the training window are not counted.
  - Endpoint (fake clock, meter-data stub): forecasts 17–23 Dec after a history ending 16 Dec with a partial 17 Dec, asks for the right 119 days, weekend higher. Trained once and served from the cache for 59 minutes, retrained after 61. Warm-up trains configured locations at start-up (the next request needs no meter-data call), and a failed warm-up does not stop the portal. 30 days give 422 with the count; bad MaLo-ID or days 0/32 give 400 without a call; unknown 404; service down 502.
- **CO₂ endpoint:** each month is its energy × that calendar month's factor (339.6 kWh × 430 g = 146.03 kg), with the total, completeness and synthetic source; it asks meter-data-service for `Month` buckets. A feed-in location keeps `Generation`. Configured factors replace the defaults, eleven factors stop the start-up, and the defaults are higher in winter than in summer. Bad MaLo-ID, reversed, missing or 367 days give 400 without a call; unknown 404; service down 502.
- **Tariff advice endpoint:** a positive billing saving becomes `Dynamic` with that amount as the difference, a negative one `Fixed` with the amount and percentage made positive, equal totals `Neither` (and no percentage when the fixed total is zero), per contract too. The configured dynamic tariff and the dates are passed on. Reversed, missing or 367-day periods give 400 without a call (a whole leap year is fine); no configured tariff gives 503 naming the setting; the empty key stops the start-up; the billing engine's 422 reason is passed on; unknown customer 404; other errors and a service that is down 502.
- **Live meter (simulated H0 household):**
  - Readings are back-to-back quarter-hours in German time with their offset, numbered from 1. A German day has 92 of them on the spring-forward day, 100 on the fall-back day and 96 otherwise.
  - Values are positive, at watt-hour resolution, reproducible with a seed, peak in the evening, and add up to 3,000–4,000 kWh a year.
  - The buffer starts with the last 24 hours ending at the current quarter-hour, keeps exactly 96 and hands out snapshots that later readings do not change.
  - Over real SignalR (long polling against the in-memory server): `GetRecent` returns the day, new readings are pushed on their own, and two clients get the same readings. A zero interval stops the start-up.
  - The hub accepts SignalR negotiation.
- **Billing client:** reads the billing engine's JSON, including dates and an open end. An unknown customer is `null`, not an error. A 404 on the list, a 500, an unreachable service, or a body of the wrong shape all become an `UpstreamException`.
- **Customer endpoints:**
  - The list passes the rows through.
  - The detail combines customer and contracts, and leaves out VAT and technical keys the page doesn't show.
  - An unknown customer gives 404.
  - A billing engine that is down gives 502 `application/problem+json` naming the service, on both endpoints.
- **Consumption endpoint:**
  - Daily and monthly ask meter-data-service for `Day` and `Month` buckets with the same days.
  - Each bucket becomes a point on its German calendar day, including the 23-hour spring-forward day, with the total, completeness and measured share.
  - A wrong check digit, an unknown granularity, reversed dates, a missing date or 367 days give 400 naming the field, and meter-data-service is not called. A leap year (366 days) is allowed.
  - An unknown market location gives 404, and a service that is down gives 502.
  - The MaLo-ID check digit is tested on valid and invalid IDs.
  - Bucket starts in `+01:00`, `+02:00` and UTC map to the right German day.
  - Per-point completeness: 92 values fill the 23-hour day and 100 the 25-hour day, 96 on the 25-hour day is 96 %, and half of December is 50 %.

- **Load-profile endpoint:**
  - Each quarter hour lands on its German day and clock time, even when the service sends UTC.
  - Both 02:00 quarter hours of the fall-back day are kept, with `+02:00` and `+01:00`.
  - A feed-in OBIS code (`1-1:2.x`) is labelled `Generation`.
  - Bad MaLo-ID, 32 days, reversed or missing dates give 400 without an upstream call; unknown location 404; service down 502.

- **Invoice endpoints:**
  - The invoice list combines the customer and their invoices from two parallel calls; a credit note keeps its negative total and names the invoice it cancels.
  - The calculation tree is passed on node by node, formulas and nested inputs included.
  - The PDF keeps its content type and file name.
  - The billing engine's 409 ("No calculation recorded", "not complete") is passed on as 409 with its title and detail, so the page can explain it; any other error is a 502. Unknown invoice or customer gives 404.

- **Message endpoints:**
  - The inbox passes `take` on; 0 or 501 is a 400 without a parser call.
  - The detail sends the stored text to the explainer and takes the message type from the explained UNH. Text the explainer cannot split gives `segments: null` with the reason; a failing explainer gives 502.
  - An upload reaches the parser byte for byte, with its charset (a Latin-1 "ß" stays one byte). The parser's 200 and 422 both become 201 with the state; its 400 stays a 400 with the parser's detail. An empty body is a 400 without a parser call, JSON a 415.

Frontend tests (`fetch` stubbed, real router and React Query):
- **Customer table:** shows a loading state, then rows with the link, market locations and "2 of 3" active contracts.
- **Customer table, failure:** a 502 shows "A backend service is unavailable" with the cause, and "Try again" loads the data. An empty list says so.
- **Contract page:** start and end dates as "1 Apr 2031", "Open-ended", tariff type and status. A 404 shows "Customer not found" instead of an error, and a 500 without a body is still an error.
- **Heat-map logic:**
  - Clock-change days are the last Sundays of March and October.
  - Every day gets 24 cells; hours without values are "missing".
  - The fall-back day's 02:00 cell holds both real hours (8 quarter hours) and is coloured by energy per hour, not the sum.
  - The spring-forward day's 02:00 is "skipped", not missing.
  - The median ignores 0 kWh hours (PV at night), and the bins split at 50/75/90/110/150/200 % of it.
- **Load-profile page:**
  - 31 rows × 24 hours, with an accessible label on each cell ("Sat, 24 Oct 2026, 18:00–19:00: 0.8 kWh").
  - Hovering shows the exact quarter hours, with the UTC offset when 02:00 happens twice and the status when a value was substituted.
  - The skipped March hour says "does not exist", and the tab link keeps the month.
  - Empty month, 404 and 502 states.
- **Invoice list:** newest first, with billing period, invoice date, total (negative for a credit note, struck through when cancelled), status and a link to each invoice. Empty list, 404 and 502 states.
- **Invoice page:**
  - Totals and lines, with unit prices to six decimals ("0.328767 EUR/day") and the VAT rate as a percentage.
  - The calculation tree opens two levels; deeper steps open on click (`aria-expanded`), and "Expand all" / "Collapse all" work.
  - An invoice without a recorded tree says so in words instead of an error box.
  - The PDF download uses the server's file name. A 409 shows why the PDF cannot be created instead of saving the error as a file.
  - A credit note names the invoice it cancels and shows "Credited"; a draft's total is not called "Amount due".
- **Message inbox:** arrival in German time with the zone (02:30 CEST and 02:30 CET on the fall-back night), type ("Not EDIFACT" when there is none), sender, reference, state and error count. An upload is sent with its detected charset, reports "received but rejected with 2 errors" with a link, and the list refreshes. A failed upload and a parser that is down show the cause. Charset detection: UTF-8 and ASCII stay UTF-8, a lone Latin-1 byte means ISO 8859-1.
- **Message page:** type and state, the history in German time, the rejection reasons (no empty badge for an error without a segment), the raw text behind a disclosure, and every segment with its values and meanings. Text that is not EDIFACT shows the reason instead of an explanation; unknown ID shows "not found".
- **Live meter page** (SignalR connection replaced by a fake): the chart and table fill with the hub's day at once, with the latest quarter-hour ("22 Dec 2026, 18:15–18:30 CET"), its average power and the 24-hour total. A pushed reading is added and the oldest dropped. A dropped connection shows "Reconnecting…" and, once back, the readings missed meanwhile. After a server restart the hub's snapshot replaces the old readings instead of mixing with them, and a reading pushed before the snapshot answer is kept. If the hub cannot be reached, "Try again" connects anew; if reconnecting gives up, the last values stay on screen. Leaving the page closes the connection.
- **Live readings window:** duplicates count once, order follows the sequence, only the newest 96 stay.
- **Consumption forecast on the page:** the card names the forecast days, the expected total and the training days (with interpolated days); the daily chart gets a legend and the table a "Forecast" column with each day's range. When another month is shown, "Show December 2026" jumps to it. A 422 is a sentence ("No forecast: …"), not an alert, and the chart stays. The monthly view asks for no forecast.
- **CO₂ page:** the annual estimate in kg (and tonnes from one tonne on), the energy and average factor behind it, and a note when the year is incomplete. All 12 months are in the table with energy, factor and CO₂ ("No values" for empty months, the share for partial ones, hollow bars in the chart). The synthetic-factor note is on screen even for an empty year. A feed-in location is "CO₂ avoided". Paging by year asks for the right dates, and the tabs keep the month. 404 and 502 states.
- **Tariff advisor page:** the sentence for each verdict ("would have saved you €14.23", "protected you from €6.45 extra cost", "would have cost the same"), with the percentage, and no switch advised for a difference under 3 %. Both totals side by side with a text "Cheaper" badge (not colour alone) on the cheaper one, the table per contract, and the synthetic-prices note. It opens on the last complete German month; "Year" compares the current year only up to the end of that month; paging and switching ask for the right dates. A 422 shows the billing engine's reason as a sentence, not an alert; 503, 404 and 502 each get their own message.
- **Sign-in:** a 401 from `/bff/auth/me` shows the sign-in page, whose button leads to the BFF's login with the current path and query as the way back; a signed-in user gets the portal; a 502 shows the error instead of a sign-in that would fail too. A customer who opens a staff page lands on their own account. The header names the user and role and signs out with a form POST. Staff get Overview, Customers, Messages and Live meter; a customer gets My account, Invoices and Tariff advisor (all on their own key) and Live meter. Any later 401 (expired session) returns to the sign-in page.
- **Accessibility:** axe-core runs on every page with realistic data (customers, contracts, invoices, invoice with its tree, messages, message detail, consumption, load profile, CO₂, tariff advisor, layout) and must find nothing; it found unnamed hour headers in the heat-map, now fixed. The skip link is the first Tab stop and moves focus to `main`. Wide tables are focusable regions. The invoice tree moves with ↑/↓/Home/End, opens and enters with →, closes and goes up with ←, and skips the inputs of closed steps. The loading skeleton announces its label and hides its blocks from screen readers.
- **Consumption page:**
  - The month's total, completeness and a data table with every day of the month. A day without values is listed as "No values", not dropped.
  - "Monthly" switches to the year's 12 months. A month with missing values shows its share ("52.15 % of values") and the "Hollow" note.
  - "Previous month" asks for the right days (28 in February).
  - A generation location is labelled "Feed-in".
  - An empty month says so instead of drawing an empty chart.
  - 404 shows "Market location not found", and 502 shows the cause with "Try again".
- **Dates and periods:**
  - A quarter-hour across the clock change names both zones ("02:45 CEST–02:00 CET").
  - The API's calendar days print the same in every browser time zone.
  - Month ranges are right in leap years, and month shifts cross year ends.
  - The current month follows the German clock: 23:30 UTC on 31 March is April.

CI runs the backend build and tests, and a separate frontend job (`npm ci`, type-check, lint, test, build) on every push.

---

## Design Decisions

See `docs/adr/` for Architecture Decision Records:

- [ADR 001](docs/adr/001-forecast-training-window.md): train the consumption forecast on the last 13 weeks, chosen by a backtest (a whole year flattened the weekly rhythm).
- [ADR 002](docs/adr/002-sign-in-through-the-bff.md): sign in through the BFF with Keycloak; tokens stay on the server, the browser holds only an `HttpOnly` cookie, and the BFF limits customers to their own data.

---

## Roadmap / Next Steps

- A demo-data seed for the compose stack (a customer with a contract, a dynamic tariff and a year of meter values), so a fresh `docker compose up` shows filled pages
- A database-backed message store in the parser, so the inbox survives a restart
- A dedicated `/health` endpoint in each backend service, so the portal checks readiness (database reachable) instead of "the process answers HTTP"
- A full WCAG 2.1 AA audit with a screen reader and contrast checks in the browser (automated axe checks run in the tests already)
- Dark mode
- HTTPS in the compose stack, Keycloak on a real database, and secrets outside the compose file (see ADR 002)
- Self-service registration that links a new login to a billing customer
- Export consumption data as CSV

---

## Kurzfassung auf Deutsch

Das Energy Portal verbindet alle drei Backend-Services zu einer einheitlichen React-Oberfläche. Kunden und Verträge, Lastgangvisualisierungen, Rechnungen mit vollständigem Berechnungsbaum und ein EDIFACT-Posteingang sind auf dedizierten Seiten verfügbar. Ein SignalR-Hub liefert simulierte Echtzeit-Zählerdaten direkt in den Browser. Eine ML.NET-SSA-Zeitreihenprognose zeigt den voraussichtlichen Verbrauch der nächsten Tage mit Konfidenzband. Ein CO₂-Schätzer berechnet monatliche Emissionen auf Basis synthetischer Netzemissionsfaktoren. Der Tarifberater vergleicht Fest- und Dynamiktarif und zeigt das Einsparpotenzial je Kunde. Die Anmeldung läuft über Keycloak (OpenID Connect): Das BFF hält die Tokens serverseitig, der Browser bekommt nur ein HttpOnly-Cookie, und Kunden sehen ausschließlich ihre eigenen Verträge, Rechnungen und Verbräuche, während Mitarbeitende alle Kunden und den EDIFACT-Posteingang sehen. Mit einem einzigen `docker compose up` starten alle Services, Datenbanken, Keycloak und das Frontend.
