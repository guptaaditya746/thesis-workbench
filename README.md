# thesis-workbench

The web UI of the thesis Evidence QA project (Vite + React + TypeScript, TanStack Query, shadcn/ui components on
Radix and Tailwind). It is a git submodule at `frontend/` of the thesis repo, whose FastAPI app (`webapp serve`)
serves the built `dist/`. It talks to the backend only over HTTP.

## Pages

| Page | Route | Backend |
|---|---|---|
| Generate | `/generate` | `/api/generate`, `/api/generate/<id>[/cancel]` |
| Collections | `/collections`, `/collections/<run>` | `/api/kgbench/collections[/<run>]`, `/api/kgbench/collections/<run>/gold` |
| Run systems | `/run` | `/api/systems`, `/api/systems/runs[/<id>[/cancel]]` |
| Evaluation | `/evaluation`, `/evaluation/<run>` | `/api/kgbench/evaluation`, `/api/kgbench/collections/<run>/evaluation` |

The pages follow the work: Generate starts the paper generator (`paperfactory.kgbench`) on a research idea and shows
its five stages while it works; Collections shows the runs under `runs/kgbench/` (made-up papers, questions, private
gold with its evidence marked in the paper text); Run systems lets N and PaperQA2 answer picked questions and shows
every question as it is worked on; Evaluation puts the scored answers side by side. The gold, its evidence and the
scores are private evaluation material; the pages mark them so (`components/kgbench/status.tsx`). A run that is
still being made, or has no evaluation files, shows what exists ("being made", "not run yet").

The frame (sidebar, header) is `src/components/layout/AppLayout.tsx`; the routes are `src/app/routes.tsx`; one file
per backend router in `src/api/`. The paper reader with highlighted spans is `src/components/paper/`. shadcn
components live in `src/components/ui/` (add one with `npx shadcn add <name>`).

## Run

```bash
npm ci
npm run dev        # Vite dev server; proxies /api to the backend
```

The dev server expects the backend API at `http://127.0.0.1:8080` (in the thesis repo:
`uv run webapp serve --port 8080`). Set `WEBAPP_API` to point the proxy elsewhere (see `vite.config.ts`).

| Command | Does |
|---|---|
| `npm run typecheck` | `tsc -b` |
| `npm test` | Vitest (jsdom; each test sets its `/api` answers with MSW) |
| `npm run lint` | ESLint |
| `npm run build` | `tsc -b` + `dist/` (not committed; build it before `webapp serve`) |

In the thesis repo, Node can come from the `frontend` uv group: `uv run --group frontend npm ci`.
`docs/baselines.md` is an old note about the removed Workbench screens.

The server reads `dist/` from `WEBAPP_DIST` (default `<thesis repo>/frontend/dist`).
