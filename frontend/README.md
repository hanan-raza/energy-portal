# energy-portal frontend

React 19 + TypeScript single-page app, built with Vite. See the [repository README](../README.md) for the full system.

| Library | Used for |
|---------|----------|
| `react-router-dom` | Pages and navigation |
| `@tanstack/react-query` | Fetching and caching data from the portal API |
| `recharts` | Consumption charts and the forecast band |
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
- `src/features/<area>/api.ts`: types and React Query hooks per area.
- `src/components`: the shared layout and the loading and error states.
- `src/lib`: the fetch helper (`ApiError` carries the problem details), date formatting and the query client.

The dev server forwards `/bff`, `/health` and `/hubs` to the backend-for-frontend on port 5267.
