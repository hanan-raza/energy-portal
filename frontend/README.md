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
npm run build       # type-check, then a production bundle in dist/
```

Layout: `src/pages` holds one component per route, `src/components` the shared layout, and `src/lib` the clients and setup (React Query).
