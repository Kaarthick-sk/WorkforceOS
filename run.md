# Run

- **MongoDB** — database.
- **RAG service** — Python AI recommendations and project analysis, port `8000`.
- **Node API** — main backend, auth, and data, port `5001`.
- **Admin app** — PM/HR dashboard, port `3001`.
- **Client app** — Team Lead portal, port `3000`.

## First time

1. Start MongoDB.

2. Create env files:
   ```powershell
   Copy-Item server\node-api\.env.example server\node-api\.env
   Copy-Item server\rag-python\.env.example server\rag-python\.env
   ```
   Set `JWT_SECRET` and the same `RAG_SHARED_SECRET` in both files.

3. Install dependencies:
   ```powershell
   cd server\node-api
   npm install

   cd ..\rag-python
   python -m venv .venv
   .\.venv\Scripts\Activate.ps1
   pip install -r requirements.txt

   cd ..\..\admin
   npm install

   cd ..\client
   npm install
   ```

4. Import demo employees (already imported; re-running is safe):
   ```powershell
   cd server\node-api
   npm run seed:employees
   ```

5. Create the PM login — uncomment and fill `USER_*` in `server\node-api\.env`, then:
   ```powershell
   npm run create-user
   ```

## Start

Terminal 1 — RAG service:
```powershell
cd server\rag-python
.\.venv\Scripts\Activate.ps1
uvicorn main:app --host 127.0.0.1 --port 8000
```

Terminal 2 — Node API:
```powershell
cd server\node-api
npm start
```

Terminal 3 — Admin app:
```powershell
cd admin
npm run dev
```

Terminal 4 — Client app:
```powershell
cd client
npm run dev
```

## Login

- Admin: the `USER_USERNAME` / `USER_PASSWORD` you set in `server\node-api\.env`.
- Team Lead: credentials are shown after creating a project in the admin app.
