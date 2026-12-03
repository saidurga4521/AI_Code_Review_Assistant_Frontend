# 🛡️ AI Code Review & Repository Assistant (Frontend)

A modern, responsive, and developer-first Frontend for the **AI Code Review & Repository Intelligence Assistant**, built with **React (Vite SPA)**, **Tailwind CSS**, **Redux Toolkit**, **Axios**, and **React Router v6+**.

---

## ⚡ Quick Start

### 1. Prerequisites
- **Node.js** v18+ installed
- **FastAPI Backend** running at `http://localhost:8000/api/v1`

### 2. Configure Environment
Create or verify your `.env` file in the root directory:
```env
VITE_API_BASE_URL=http://localhost:8000/api/v1
```

### 3. Install & Start Development Server
```bash
npm install
npm run dev
```
Open **`http://localhost:5173`** in your browser.

### 4. Build for Production
```bash
npm run build
```

---

## 🏗️ Architecture & Core Systems

```
src/
├── api/                     # Centralized HTTP & Service Layer
│   ├── client.js            # Axios client with JWT auto-injection & 401 interceptors
│   ├── endpoints.js         # Single source of truth for all backend API routes
│   ├── authService.js       # Register, Login, Me endpoints
│   ├── githubService.js     # GitHub App connect URL, callback, status, & repo sync
│   ├── repoService.js       # Repositories, Indexing, Chunks, Codebase Q&A
│   ├── reviewService.js     # PR Reviews, Findings, Diffs
│   ├── actionService.js     # Human-in-the-Loop Pending Actions & Approvals
│   └── feedbackService.js   # Finding feedback ratings & Model precision stats
├── components/
│   ├── common/              # SeverityBadge, StatusBadge, ConnectionBadge, VisibilityBadge, Modal, FeedbackWidget
│   ├── code/                # Unified DiffViewer with line numbers & copy
│   └── layout/              # Sidebar, Navbar, AppLayout, ProtectedRoute
├── pages/
│   ├── Login.jsx            # Split-screen login with automated JWT session persistence
│   ├── SignUp.jsx           # Split-screen account registration with validation
│   ├── Dashboard.jsx        # GitHub App connection panel, synced repos, quick stats, Connect & Index modals
│   ├── GitHubCallback.jsx   # Handles GitHub App installation callback & initial repo sync
│   ├── RepoDetail.jsx       # 4-Tab Workspace (RAG Q&A, PR Audit, Chunks, Telemetry)
│   └── ActionsInbox.jsx     # Human-in-the-Loop staged patch approval center
├── store/                   # Redux Toolkit global state
│   ├── index.js             # Store configuration (auth, repos, github)
│   ├── authSlice.js         # Session state, JWT token, user profile
│   ├── githubSlice.js       # GitHub App installation status, connect flow & sync state
│   └── repoSlice.js         # Repository list, active repo, status & synced repo merging
├── App.jsx                  # React Router DOM layout & route definitions
├── main.jsx                 # Provider mounting
└── index.css                # Tailwind directives & custom scrollbars
```

---

## 🔌 Complete Backend API Mapping

Base URL: `http://localhost:8000/api/v1`

| Category | Method | Endpoint | Description | UI Location |
|---|---|---|---|---|
| **Auth** | `POST` | `/auth/register` | Register new user account | `/register` |
| **Auth** | `POST` | `/auth/login` | Authenticate & retrieve JWT access token | `/login` |
| **Auth** | `GET` | `/auth/me` | Fetch authenticated user profile | `ProtectedRoute` & Navbar |
| **GitHub** | `GET` | `/github/connect-url` | Get GitHub App installation URL | Dashboard ("Connect GitHub") |
| **GitHub** | `POST` | `/github/callback` | Finalize installation & sync initial repos | `/github/callback` |
| **GitHub** | `GET` | `/github/status` | Fetch GitHub App connection & account metadata | Dashboard Connection Panel |
| **GitHub** | `POST` | `/github/sync` | Re-sync repositories from GitHub installation | Dashboard ("Sync Repositories") |
| **Repos** | `GET` | `/repositories/` | List repositories owned by current user | Dashboard (`/`) |
| **Repos** | `POST` | `/repositories/` | Connect/register a manual repository | "Manual Repo" Modal |
| **Repos** | `GET` | `/repositories/{id}` | Fetch repository details | `/repos/:id` |
| **Repos** | `POST` | `/repositories/{id}/index?repo_path=...` | Trigger AST chunking & vector embeddings | "Trigger Index" Modal & Detail Bar |
| **Repos** | `GET` | `/repositories/{id}/chunks` | Inspect all indexed AST code chunks | `/repos/:id` (AST Chunks Tab) |
| **Repos** | `POST` | `/repositories/{id}/ask` | Codebase Q&A with evidence grounding | `/repos/:id` (Codebase Q&A Tab) |
| **Reviews**| `POST` | `/repositories/{id}/review` | Submit git diff for security & quality audit | `/repos/:id` (PR Review Tab) |
| **Reviews**| `GET` | `/repositories/{id}/reviews` | Fetch history of automatic & manual PR reviews | `/repos/:id` (Review History) |
| **Reviews**| `GET` | `/reviews/{review_id}` | Fetch single review with all findings | `/repos/:id` (Review Selection) |
| **HITL** | `GET` | `/actions/pending` | List staged write actions requiring human review | `/actions` (Approval Center) |
| **HITL** | `POST` | `/actions/{id}/approve` | Approve staged patch with resolution comment | `/actions` (Approve Dialog) |
| **HITL** | `POST` | `/actions/{id}/reject` | Reject staged patch with rationale | `/actions` (Reject Dialog) |
| **Feedback**| `POST` | `/findings/{id}/feedback` | Submit `ACCURATE_FIX` vs `FALSE_POSITIVE` rating | Inline on each finding card |
| **Feedback**| `GET` | `/repositories/{id}/feedback_stats` | Fetch precision score & accuracy metrics | `/repos/:id` (Model Telemetry Tab) |

---

## 🧪 Local Testing Workflow

### Step 1: Create an Account & Log In
1. Navigate to `http://localhost:5173/register`.
2. Fill in **Full Name**, **Email**, and **Password** (minimum 6 characters).
3. Sign in at `/login`. Your JWT access token is stored in `localStorage` and attached automatically by Axios.

### Step 2: Connect GitHub App & Sync Repositories
1. On the **Dashboard**, click **"Connect GitHub"** (or **"Connect GitHub App"**).
2. You are redirected to GitHub to install the App and select repositories.
3. GitHub redirects back to `/github/callback`, which sends the `installation_id` to `POST /github/callback`, syncs your repositories, and returns you to the Dashboard.
4. Once connected, the Dashboard displays your `@account_login`, installation ID, **"Sync Repositories"**, and **"Manage on GitHub"** links.
5. Each synced repository card displays its **Private/Public** badge and **Connection Status** (`CONNECTED`, `DISCONNECTED`, `UNINSTALLED`).

### Step 3: Trigger AST Indexing (for Codebase RAG)
1. Click **"Trigger Index"** on a repository card.
2. Provide the local path on the backend machine (e.g. `C:\repos\my-repo`) and click **"Start Indexing"**.
3. Status transitions from `UNINDEXED` ➔ `INDEXING` ➔ `READY`.

### Step 4: Ask Questions & Inspect Automatic PR Reviews
1. Click any repository card to open `/repos/:id`.
2. Use **Codebase Q&A (RAG)** to ask questions and click citation badges (`L12-L35`) to inspect source evidence.
3. Open **PR Review & Security Audit**:
   - For `CONNECTED` GitHub repositories, new PRs and pushes are automatically reviewed in the background by your backend and listed under **Review History** (use **Refresh Reviews** to pull the latest runs).
   - You can also run an on-demand diff audit using **"Load Sample Vulnerable Diff"** or pasting a `git diff`.
4. Rate findings with **Thumbs Up / Thumbs Down** to update **Model Telemetry**.

### Step 5: Human-in-the-Loop Approval Center
1. Open **Human Approvals** (`/actions`) in the sidebar.
2. Inspect staged diff payloads awaiting approval and click **Approve & Apply Patch** or **Reject Patch**.
