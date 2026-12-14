# 🏢 Workforce Management System with RAG Support

A complete, high-performance Workforce Management System featuring an integrated **RAG (Retrieval-Augmented Generation)** service for intelligent team recommendations and project risk analysis.

## 🚀 Tech Stack

- **Frontend**: React (Vite) + Vanilla CSS (Premium Dark Theme)
- **Backend**: Node.js + Express + MongoDB + JWT
- **RAG Service**: Python FastAPI + SentenceTransformers + FAISS
- **Database**: MongoDB (Local or Atlas)
- **AI Models**: `all-MiniLM-L6-v2` for embeddings

---

## 📂 Project Structure

```text
workforce-system/
├── client/                 # React app for Team Lead Portal (Port 3000)
├── admin/                  # React app for PM / HR Dashboard (Port 3001)
├── server/
│    ├── node-api/          # Main Express API (Port 5001)
│    └── rag-python/        # Python RAG Service (Port 8000, local only)
```

---

## 🛠️ Installation & Setup

### 1. Prerequisites
- Node.js (v18+)
- Python (3.9+)
- MongoDB (Running locally on `mongodb://localhost:27017/workforce`)

### 2. One-Command Setup
From the repo root:
```bash
npm run setup
```

This creates both `.env` files with matching secrets, installs all npm packages
(root, Node API, admin, client), creates `server/rag-python/.venv`, and installs
the Python requirements. Existing files are left untouched, so it is safe to
re-run.

Run one part only if needed: `npm run setup:env`, `npm run setup:node`, or
`npm run setup:rag`.

<details>
<summary>Manual setup</summary>

```bash
cp server/node-api/.env.example server/node-api/.env
cp server/rag-python/.env.example server/rag-python/.env
```
Set a long random `JWT_SECRET`, and set the **same** `RAG_SHARED_SECRET` value in both
files. The secret authenticates Express-to-FastAPI calls and must never be added to
a frontend environment file. Adjust `CORS_ORIGINS` and `RAG_ALLOWED_ORIGINS` for
the origins you actually run.

The Node API reads only `server/node-api/.env`. The Python service reads only
`server/rag-python/.env`.

```bash
npm install
npm --prefix server/node-api install
npm --prefix admin install
npm --prefix client install

cd server/rag-python
python -m venv .venv
./.venv/Scripts/activate
pip install -r requirements.txt
```
</details>

### 3. Start Everything
```bash
npm run dev
```
Starts the RAG service (`8000`), Node API (`5001`), admin app (`3001`), and client
app (`3000`) in one terminal. `Ctrl+C` stops all of them. Use `npm run dev:api`,
`npm run dev:rag`, `npm run dev:admin`, or `npm run dev:client` to start one.

### 4. Demo Data
```bash
npm run seed
```

### 5. Create a PM or HR Account
There is no built-in administrator login. Add these lines to
`server/node-api/.env` (uncomment them), then run the command once:

```env
USER_USERNAME=admin
USER_PASSWORD=choose-a-strong-password
USER_ROLE=PM
USER_FULLNAME=Administrator
```

```bash
cd server/node-api
npm run create-user
```

`USER_ROLE` accepts `PM`, `HR`, or `TeamLead`. Re-running the command updates the
existing account. After creating the account, you can comment the password line
out again. Team Lead accounts are also created automatically when a PM creates a
project.

### 6. Admin App Setup
```bash
cd admin
npm install
npm run dev
```
Sign in with the PM or HR account created above.

### 7. Client App Setup
```bash
cd client
npm install
npm run dev
```
Sign in with a Team Lead account.

---

## 🔐 Authorization Model

| Area | PM | HR | Team Lead |
| --- | --- | --- | --- |
| Employees: view | ✅ | ✅ | ❌ |
| Employees: add / delete | ❌ | ✅ | ❌ |
| Projects: list / create / update / delete | ✅ | ❌ | ❌ |
| Projects: view own project | ✅ | ❌ | ✅ |
| Project allocation | ✅ | ❌ | ✅ (own project) |
| RAG recommendations / employee sync | ✅ | ❌ | ❌ |
| RAG analysis / summary | ✅ | ❌ | ✅ (own project) |

Roles are read from the database, never from the login request body. Invalid or
expired JWTs return `401`; authenticated but unauthorized requests return `403`.
The RAG service requires the `X-RAG-Secret` header for every data endpoint.

---

## 🧪 Tests

```bash
cd server/node-api
npm test

cd server/rag-python
python -m unittest discover -s . -p "test_*.py"
```

The Node tests use the built-in `node --test` runner and stub external modules, so
they do not require `npm install`. The application itself still requires its normal
dependencies.

---

## 🌱 Demo Data

A set of 24 fictional employees is included at:
`server/node-api/seed/employees.sample.json`

Import or refresh it with:

```bash
cd server/node-api
npm run seed:employees
```

The seed is idempotent: it matches employees by email, inserts missing records,
and leaves existing project assignments untouched.

To import with MongoDB tools instead:

```bash
mongoimport --db workforce --collection employees --jsonArray --file server/node-api/seed/employees.sample.json
```

After importing, restart the Node API (and start the RAG service) so the employee
list is synchronized to the recommendation index.

---

## 🤖 RAG Features

1. **Intelligent Team Selection**: When a PM creates a project, the system analyzes the "Technical Requirements" and "Problem Statement" against the employee database using **FAISS vector search** to recommend the most suitable members.
2. **Project Risk Analysis**: On the Team Lead Dashboard, the RAG engine generates a real-time risk assessment based on project complexity and team size.
3. **AI Project Assistant**: A dedicated chat box in the Project Detail page allows users to ask complex questions like *"What are the technical risks of this project?"* or *"Who is responsible for the API integration?"* using retrieved project context.
