# Chess Online

Real-time multiplayer chess platform built with Next.js 14, Express, Socket.IO, and MongoDB. The application runs Stockfish 10 WebAssembly and a Negamax AI opponent inside browser Web Workers, and pairs match telemetry with a TypeScript K-Means machine learning pipeline to diagnose player weaknesses and recommend puzzles.

- **System architecture and diagrams:** [livrables/ARCHITECTURE.md](livrables/ARCHITECTURE.md)
- **API reference (local Swagger UI):** `http://localhost:5000/api/docs`
- **Live demo:** Production portfolio deployment in progress (previously deployed for graduation capstone defense)

## What this project does

### Real-time multiplayer and tournaments
- **Rated matchmaking:** Pairs players by Elo via a 1.5-second Socket.IO matchmaking loop and updates ratings on match completion.
- **Private friend rooms:** Creates invite-only games with 6-character room codes and shareable `/?room=XXXXXX` invite links.
- **Knockout tournaments:** Runs 4-player and 8-player single-elimination brackets with round countdowns, automatic active-tournament recovery on server restart, and Armageddon tiebreaks when a bracket match ends in a draw.
- **Event-driven clocks and disconnect recovery:** Calculates elapsed time on move submission with server-side timeouts instead of 1-second broadcast loops, holds disconnected games for 45 seconds before forfeit, and enforces one active socket session per account.

### Client-side engines and match analysis
- **Offline AI opponent:** Negamax search with Alpha-Beta pruning, piece-square tables, and MVV-LVA move ordering in a dedicated Web Worker across three levels (800, 1300, and 2000 Elo).
- **Stockfish 10 WASM analysis:** Runs Stockfish inside a separate Web Worker with sequential Promise queue serialization, `AbortSignal` cancellation, and 4-field FEN memoization.
- **Move classification and review:** Computes Centipawn Loss (CPL) per move (`BEST`, `EXCELLENT`, `GOOD`, `INACCURACY`, `MISTAKE`, `BLUNDER`), exponential-decay move accuracy (`100 * exp(-0.005 * CPL)`), interactive replay with evaluation graphs, and one-click FEN/PGN copy.

### Player profiling and puzzle recommendations
- **8-dimensional feature extraction:** Aggregates opening, middlegame, and endgame CPL and blunder rates, time-pressure blunder rate (under 30 seconds remaining), and average thinking time from analyzed matches.
- **K-Means style clustering:** Normalizes features with `StandardScaler` and classifies players into four playing styles using a MongoDB-persisted K-Means model (`k = 4`, cold-start bootstrapped with 120 synthetic profiles and evaluated by Silhouette score).
- **Weakness diagnosis and adaptive puzzles:** Identifies the weakest game phase via weighted CPL/blunder penalties, renders an 8-axis SVG radar chart on the profile view, and recommends tactical puzzles matched to `[userElo - 150, userElo + 250]`.

## Tech stack

| Layer | Technologies |
|---|---|
| Frontend | Next.js 14 (App Router), React 18, TypeScript, TailwindCSS, `chess.js`, `react-chessboard`, `socket.io-client`, `@react-oauth/google`, Stockfish 10 WASM (Web Worker) |
| Backend | Node.js, Express, TypeScript, Socket.IO, Mongoose ODM, JWT (Access + `httpOnly` Refresh cookie), `bcryptjs`, Google OAuth 2.0 (`google-auth-library`), Swagger UI |
| Database | MongoDB (Atlas or local instance) |
| Machine learning | Pure TypeScript `StandardScaler`, `KMeans`, `WeaknessAnalyzer`, and `RecommendationService` |

## Project structure

```text
Chess/
├── apps/
│   ├── frontend/                 # Next.js 14 web client (desktop & mobile responsive)
│   │   ├── public/stockfish/     # Stockfish 10 JS and WASM binaries
│   │   └── src/
│   │       ├── app/              # App Router layout, root page, global styles
│   │       ├── components/       # Board, modals, analysis dashboard, tournament bracket, profile
│   │       ├── hooks/            # Socket, chess engine, live analysis, and modal hooks
│   │       ├── services/analysis/# StockfishBridge, AnalysisEngine, CPL classification, reports
│   │       ├── workers/          # Negamax AI worker and analysis worker
│   │       └── data/, utils/     # Static puzzles/lessons, API URL helper, material & audio utils
│   └── backend/                  # Express REST API + Socket.IO server
│       └── src/
│           ├── config/           # MongoDB connection and OpenAPI/Swagger definition
│           ├── middlewares/      # JWT verification, request logger, global error handler
│           ├── modules/          # auth, user, match, tournament, puzzle, ml, health
│           ├── scripts/          # Database seeding and tournament verification script
│           └── utils/, types/    # Elo calculator and standardized API responses
├── livrables/
│   └── ARCHITECTURE.md           # Full system architecture, data models, and event contracts
└── docs/                         # Original Vietnamese graduation capstone SRS and report
```

## Quick start

### Prerequisites
- Node.js 18 or higher and npm
- MongoDB (local server on port `27017` or MongoDB Atlas URI)

### 1. Install dependencies

```bash
cd apps/backend
npm install

cd ../frontend
npm install
```

### 2. Configure environment variables

Create `apps/backend/.env`:

```env
PORT=5000
MONGODB_URI=mongodb://127.0.0.1:27017/chess_online
JWT_SECRET=replace_with_a_strong_secret
JWT_REFRESH_SECRET=replace_with_a_second_strong_secret
CLIENT_URL=http://localhost:3000
GOOGLE_CLIENT_ID=optional_google_oauth_client_id
NODE_ENV=development
```

Create `apps/frontend/.env.local`:

```env
NEXT_PUBLIC_API_URL=http://localhost:5000
NEXT_PUBLIC_SOCKET_URL=http://localhost:5000
NEXT_PUBLIC_GOOGLE_CLIENT_ID=optional_google_oauth_client_id
```

### 3. Seed tactical puzzles (optional)

```bash
cd apps/backend
npm run seed
```

### 4. Run development servers

```bash
# Terminal 1: Backend API & Socket.IO server (http://localhost:5000)
cd apps/backend
npm run dev

# Terminal 2: Frontend Next.js client (http://localhost:3000)
cd apps/frontend
npm run dev
```

Health check is available at `GET http://localhost:5000/api/v1/health` and Swagger documentation at `http://localhost:5000/api/docs`. To inspect pre-analyzed matches and the 8-axis ML profile without creating an account, open the sign-in modal and use the one-click demo account button (`POST /api/v1/auth/demo`).

### 5. Run automated tests

Both apps use Node.js's built-in `node:test` runner with zero extra test dependencies (also executed automatically in `.github/workflows/ci.yml`):

```bash
# Backend unit & Express API tests (Elo, StandardScaler/K-Means/WeaknessAnalyzer, CORS, REST routes)
cd apps/backend
npm test

# Frontend TypeScript check & Stockfish analysis classification tests
cd apps/frontend
npm run typecheck
npm test
```

## Engineering roadmap

- [x] System architecture documentation ([livrables/ARCHITECTURE.md](livrables/ARCHITECTURE.md)) and English repository guide
- [x] Security hardening (CORS allowlist via `CLIENT_URL`, zero-trust JWT/DB Elo matchmaking, 2h/7d token alignment, English OpenAPI spec)
- [x] Automated unit and API test suite (`node:test`) with GitHub Actions CI
- [x] Frontend `page.tsx` refactor, one-click recruiter demo account, shareable invite links, FEN/PGN copy, and Android-ready PWA manifest
- [ ] Production live demo deployment (Vercel + cloud Node.js backend + MongoDB Atlas)
