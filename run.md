# Run

- **MongoDB** — database.
- **RAG service** — Python AI recommendations and project analysis, port `8000`.
- **Node API** — main backend, auth, and data, port `5001`.
- **Admin app** — PM/HR dashboard, port `3001`.
- **Client app** — Team Lead portal, port `3000`.

## First time

Requirements: Node.js 18+, Python 3.9+, and MongoDB running locally.

1. Start MongoDB.

2. From the repo root, install everything (env files, npm packages, Python venv):
   ```powershell
   npm run setup
   ```
   This creates both `.env` files with matching secrets automatically. It skips
   files that already exist, so it is safe to re-run.

   First run downloads Python packages (~2 GB with PyTorch) and can take several
   minutes. To install only one part: `npm run setup:env`, `npm run setup:node`,
   or `npm run setup:rag`.

3. Import demo employees (already imported; re-running is safe):
   ```powershell
   npm run seed
   ```

4. Create the PM login — uncomment and fill `USER_*` in `server\node-api\.env`, then:
   ```powershell
   npm run create-user
   ```

## Start everything

From the repo root:
```powershell
npm run dev
```

This starts all four services in one terminal. Press `Ctrl+C` to stop them all.

## Or start services individually

```powershell
npm run dev:rag     # RAG service, port 8000
npm run dev:api     # Node API, port 5001
npm run dev:admin   # Admin app, port 3001
npm run dev:client  # Client app, port 3000
```

## Tests

```powershell
npm test
npm run test:rag
```

## Login

- Admin: choose **PM** or **HR** in the dropdown on `http://localhost:3001` and enter the matching `PM_PASS` / `HR_PASS` from `server\node-api\.env`. Restart the API after changing these values.
- Team Lead: credentials are shown after creating a project in the admin app. TLs can lead more than one project and stay selectable in the Team Lead dropdown.
