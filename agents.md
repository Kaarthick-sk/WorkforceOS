# Agent instructions

## Repo map

- `admin/` — PM/HR Vite + React app, port `3001`. Uses plain CSS and local SVG icons. No chart dependencies.
- `client/` — Team Lead Vite + React app, port `3000`. Uses chart.js via `ChartRenderer`.
- `server/node-api/` — Express + MongoDB + JWT API, port `5001`.
- `server/rag-python/` — FastAPI RAG service, port `8000`, local-only behind `X-RAG-Secret`.
- Root scripts wire all services: `npm run dev`, `npm test`, `npm run test:rag`, `npm run setup`.

## Golden rules

1. Reuse existing routes, services, schemas, components, design tokens, and data paths. Do not add a new API, schema, or duplicate data layer for UI convenience.
2. Use real database data only. Never invent placeholder employees, projects, responsibilities, or status values.
3. Keep authorization server-side. Roles come from the database/JWT, never the request body.
4. Project-scoped features must always send `project_id` and rely on `authorizeProjectAccess`. PM may access any project; Team Lead may access only their own.
5. Never let project-specific AI/RAG answers mix in unrelated projects or unrelated employees. The project record is the source of truth.
6. Do not expose employee emails, skills, or unrelated records through detail endpoints or RAG payloads. Return only restricted assignment fields.
7. Preserve existing Risk Analysis, Delete, allocation, and authentication behavior unless explicitly asked to change it.
8. Match the existing dark theme and responsive layout. Prefer existing CSS classes before adding new ones.
9. Keep changes small and local. No broad refactors, redesigns, or dependency additions unless required.

## Frontend notes

- Admin pages use `AdminLayout`, `Sidebar`, `api` from `admin/src/services/api.js`, and classes from `admin/src/index.css`.
- Client pages use `Navbar`, `api` from `client/src/services/api.js`, and `ChartRenderer` where charts are required.
- If adding an icon import in `admin/src/components/Icons.jsx`, make sure the export name matches exactly. Existing admin pages import many icons from that file.
- Admin must not import `ChartRenderer` or chart.js. If a chart is returned there, show text only.
- Keep loading, empty, error, and back-navigation states consistent with neighboring pages.

## Backend notes

- Route auth is centralized in `middleware/authMiddleware.js` and `middleware/projectAccess.js`.
- Keep field validation in `utils/validation.js`; reject malformed input with `400`, unauthorized with `403`, missing auth with `401`.
- RAG calls go through `services/ragClient.js`; never call the Python service directly from a browser.
- `services/projectTeam.js` builds the restricted `teamMembers` view for `GET /api/projects/:id` and RAG context. Keep it allowlisted.
- When `req.project` exists, `ragController` must use DB values over request-body values and scope chart data to that one project.
- Server tests use `node --test` and stub modules by patching `Module._load`. Do not require Mongo or network services in unit tests.

## Python RAG notes

- Only Express should call FastAPI, using the shared `X-RAG-Secret`.
- `AnalyzeRequest` fields are the contract between Node and Python. Add fields to both sides together.
- Project answers should use only the supplied project context and assignment details. Do not query FAISS for unrelated employees in project-specific answers.
- Keep console output ASCII-safe where possible; tests may run on cp1252 consoles.
- If full Python tests cannot run locally because dependencies are missing, still run `python -m py_compile` on changed files and say so clearly.

## Verification before finishing

Run the relevant checks:

```bash
npm test                         # root: Node API tests
npm --prefix admin run build
npm --prefix client run build
npm run test:rag                 # requires the Python venv/dependencies
```

Then report exactly what passed and what could not be run. Do not claim manual UI verification unless it was actually performed.

## Security and style

- Never commit secrets, `.env` files, tokens, passwords, or generated temporary scripts.
- Prefer clear, imperative one-line commit messages.
- Do not stage or commit unless the user asks.
