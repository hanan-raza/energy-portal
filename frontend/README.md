# energy-portal frontend

React 19 + TypeScript single-page app, built with Vite. See the [repository README](../README.md) for the full system.

| Library | Used for |
|---------|----------|
| `react-router-dom` | Pages and navigation |
| `@tanstack/react-query` | Fetching and caching data from the portal API |
| `recharts` | Consumption charts and the forecast band |
| `@microsoft/signalr` | The live meter stream |
| `tailwindcss` (v4, Vite plugin) | Styling |

```bash
npm ci              # install exactly what package-lock.json says
npm run dev         # dev server with hot reload, http://localhost:5173
npm run type-check  # TypeScript, no output files
npm run lint        # oxlint
npm test            # Vitest + Testing Library in jsdom
npm run build       # type-check, then a production bundle in dist/
```

Layout:
- `src/pages`: one component per route, with its tests next to it.
- `src/features/<area>/api.ts`: types and React Query hooks per area. The live meter uses `src/features/live` (connection, `useLiveMeter` hook, readings window) instead of React Query.
- `src/components`: the shared layout and the loading and error states.
- `src/lib`: the fetch helper (`ApiError` carries the problem details), date, energy and period helpers (months in German time), and the query client.

Accessibility:
- A "Skip to main content" link is the first Tab stop on every page, and every control shows the same teal focus ring (`:focus-visible`, so mouse clicks don't).
- Tables that may scroll sideways sit in a named, focusable region (`TableScroll`), so the keyboard can reach columns off-screen.
- The "explain my bill" tree keeps its disclosure buttons for Tab, and adds arrow keys like a file tree: ↑/↓ between steps, → opens or enters, ← closes or goes up, Home/End. A hint under the buttons says so.
- Decorative arrows in link texts are hidden from screen readers, and "Back" links name their target.
- While data loads, each page shows a grey skeleton in its own shape (table, chart, detail, cards) with the label as a status message. The pulse is off for readers who asked for reduced motion.
- Every page test also runs [axe-core](https://github.com/dequelabs/axe-core) on the rendered page and fails on any violation. Colour contrast is checked on screenshots instead, because jsdom does not paint.

The chart pages (consumption, live meter, CO₂) are loaded with `React.lazy`: Recharts is the largest library, so pages without charts load without it.

Charts have one series in one colour, `#0d9488` (teal-600), which passes the contrast and lightness checks on the white card. Hollow bars and points mark days or months with missing values. Each chart has a "Show values as a table" view for screen readers and for exact numbers.

The dev server forwards `/bff`, `/health` and `/hubs` to the backend-for-frontend on port 5267.

The load-profile heat-map is a plain HTML table, not a chart library, so every cell has an accessible label. Its colour scale is diverging around the **month's median hour**: blue is below typical, grey is typical (90–110 %), red is above. Centring on the location's own median makes peaks stand out for a household (evening) and a PV plant (midday) alike. Hours with 0 kWh are white, missing hours hatched, and the hour skipped when clocks go forward is a dashed outline. On the day the clocks go back, the 02:00 cell holds two real hours and is coloured by energy per hour.

The invoice page renders the billing engine's "explain my bill" tree with a recursive `CalculationTree` component. Each step is a disclosure button (`aria-expanded`) over its inputs. The first two levels are open, so the reader sees the total, the net total and each line; prices and readings open on demand. The PDF is fetched rather than linked: a 409 ("not complete") becomes a message on the page instead of a `.pdf` file holding JSON.

The message inbox polls every 15 seconds, because market partners send messages straight to the parser, not only through the upload button. Times are shown in German time with the zone ("02:30:00 CEST" and "02:30:00 CET" are two different instants on the fall-back night). An upload sends the file's bytes unchanged. EDIFACT files carry no charset, so the page labels them UTF-8 if they decode as UTF-8 and ISO 8859-1 (the UNOC character set) if not, and the parser decodes them.

The live meter page connects to the SignalR hub with automatic reconnect (after 0, 2, 10 and 30 s). While it reconnects, an amber "Reconnecting…" banner keeps the last values on screen; after a reconnect the page asks the hub for its last 96 readings and takes that snapshot as the truth, so a restarted server (whose numbering starts again at 1) never mixes with the old readings. If reconnecting gives up, a red banner offers "Try again". The line is drawn without animation, since a new point every few seconds would otherwise redraw it constantly. The page takes the connection as a parameter, so tests drive it with a fake that pushes, drops and restores.

The CO₂ page multiplies each month's energy by that month's grid factor in the BFF and shows the calculation in the table (energy × g/kWh = kg). The factors are synthetic, so a note saying so sits above the figures on every view, empty years included. For a PV feed-in location the same number is labelled "CO₂ avoided".

The tariff advisor shows the customer's fixed-tariff total and the dynamic-tariff total side by side, under one sentence with the verdict. The billing engine prices both, and the BFF turns its signed saving into `cheaper` plus a positive `difference`, so the page never has to remember which sign means what. A difference under 3 % of the fixed total is called small rather than a reason to switch. The page opens on the last month that is over in Germany, because the month still running has no complete values; "Year" means the year so far. The period lives in the URL (`?period=2026-11` or `?period=2026`).
