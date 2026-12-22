# System architecture

This document describes the runtime architecture, data flow, module boundaries, and engineering trade-offs of the **Chess Online** platform. All paths, schemas, REST endpoints, and Socket.IO events below match the current codebase under `apps/frontend/` and `apps/backend/`.

## 1. High-level overview

Chess Online is split into a Next.js 14 frontend and a Node.js/Express + Socket.IO backend backed by MongoDB. Compute-heavy chess search and position evaluation run inside browser Web Workers so the backend stays lightweight and handles real-time state coordination, persistence, authentication, and ML profile inference.

```mermaid
flowchart LR
  subgraph Client["Browser client (Next.js 14 / React 18)"]
    UI["App Router UI & Board"]
    BotWorker["Negamax AI Worker"]
    SFWorker["Stockfish 10 WASM Worker"]
    UI <--> BotWorker
    UI <--> SFWorker
  end

  subgraph Server["Backend server (Express + Socket.IO)"]
    REST["REST API (/api/v1/*)"]
    Gateway["MatchGateway & Managers"]
    ML["ML Pipeline (StandardScaler + K-Means)"]
    REST --> ML
  end

  DB[("MongoDB Atlas / Local")]

  UI <-- "HTTPS / JSON + httpOnly Cookie" --> REST
  UI <-- "WebSocket (Socket.IO)" --> Gateway
  REST --> DB
  Gateway --> DB
  ML --> DB
```

### Repository layout

| Path | Responsibility |
|---|---|
| `apps/frontend/src/app/` | Next.js App Router shell, global styles, metadata, and root page |
| `apps/frontend/src/components/` | Board, modals, match analysis dashboard, tournament bracket, puzzle view, and profile charts |
| `apps/frontend/src/hooks/` | Socket lifecycle, chess engine hook, live analysis queue, modal and game-over state |
| `apps/frontend/src/services/analysis/` | Stockfish UCI bridge, CPL classification, accuracy formula, cache, and report builder |
| `apps/frontend/src/workers/` | Isolated Web Workers for the offline Negamax bot and Stockfish analysis |
| `apps/backend/src/modules/auth/` | Email/password auth, Google OAuth 2.0, and dual-token JWT rotation |
| `apps/backend/src/modules/match/` | `MatchGateway`, Elo matchmaking, private friend rooms, and tournament match orchestration |
| `apps/backend/src/modules/tournament/` | 4-player and 8-player single-elimination bracket persistence and lifecycle |
| `apps/backend/src/modules/ml/` | 8-feature extraction, StandardScaler, K-Means (`k = 4`), weakness scoring, and puzzle recommendations |
| `apps/backend/src/modules/puzzle/` | Tactical puzzle storage and admin seeding |
| `apps/backend/src/modules/user/` | User profile queries and Elo leaderboard |

## 2. Real-time match and tournament engine

Real-time gameplay runs through `MatchGateway` (`apps/backend/src/modules/match/match.gateway.ts`), which delegates queue, private room, and bracket workflows to three managers: `MatchmakingManager`, `FriendRoomManager`, and `TournamentMatchManager`.

```mermaid
sequenceDiagram
  participant W as White client
  participant GW as MatchGateway
  participant B as Black client
  participant DB as MongoDB

  W->>GW: join_queue (JWT user / guest)
  B->>GW: join_queue
  Note over GW: Matchmaker loop runs every 1.5s
  GW-->>W: match_found (roomId, color, clocks)
  GW-->>B: match_found (roomId, color, clocks)

  W->>GW: send_move (roomId, from, to, promotion)
  Note over GW: Validate with chess.js, update clock, reschedule timeout
  GW-->>W: receive_move (fen, san, clocks, telemetry)
  GW-->>B: receive_move (fen, san, clocks, telemetry)

  Note over GW: On checkmate / draw / resign / timeout
  GW->>DB: Persist Match & update Elo ratings
```

### Core design choices

1. **Server-authoritative validation:** Every incoming `send_move` event is validated against the server-side `chess.js` instance stored in `activeRooms` (`Map<string, GameState>`). Invalid moves are rejected with `move_error`.
2. **Event-driven clocks:** Instead of broadcasting a 1-second tick loop for every room, the server computes elapsed time when a move arrives and schedules a single `setTimeout` (`scheduleTimeout`) for the active player's remaining milliseconds. Clients interpolate the countdown locally between moves.
3. **Disconnect grace window:** When a player disconnects mid-game, the server emits `player_disconnected` and starts a 45-second timer (`45000` ms). Reconnecting via `reconnect_match` restores the board state and clocks; failing to return forfeits the game.
4. **Single-session enforcement:** `register_user` maps each authenticated `userId` to one active socket in `userSockets`. Signing in from another device emits `force_logout` and disconnects the previous socket.
5. **Knockout tournaments and Armageddon:** Brackets support 4 or 8 players. On startup, `TournamentMatchManager.recoverActiveTournaments()` scans MongoDB to resume in-progress tournaments after a process restart. If a knockout game ends in a draw, the system launches an Armageddon tiebreak where Black receives draw odds (Black advances on a draw, on White timeout, or on Black timeout when White lacks mating material).

### Socket.IO event contract

| Domain | Client to server | Server to client |
|---|---|---|
| Session | `register_user`, `unregister_user` | `register_error`, `force_logout` |
| Matchmaking | `join_queue`, `leave_queue` | `queue_joined`, `queue_left`, `queue_error`, `match_found` |
| Friend room | `create_friend_room`, `join_friend_room`, `cancel_friend_room` | `friend_room_created`, `friend_room_cancelled`, `friend_room_error`, `match_found` |
| Gameplay | `send_move`, `resign_match`, `offer_draw`, `accept_draw`, `decline_draw`, `reconnect_match`, `share_move_analysis` | `receive_move`, `move_error`, `opponent_resigned`, `draw_offered`, `draw_declined`, `draw_cancelled`, `game_draw`, `player_disconnected`, `player_reconnected`, `match_reconnected`, `reconnect_error`, `sync_move_analysis` |
| Tournament | `join_tournament`, `leave_tournament`, `start_tournament`, `cancel_tournament` | `tournament_updated`, `tournament_started`, `round_countdown`, `tournament_finished`, `tournament_cancelled`, `tournament_error`, `match_found` |

## 3. Client-side chess engines and analysis pipeline

Running engines in browser Web Workers avoids CPU contention on the Node.js event loop and keeps hosting costs low.

- **Offline AI opponent (`apps/frontend/src/workers/stockfish.worker.ts`):** Implements Negamax with Alpha-Beta pruning, piece values, pawn and knight piece-square tables, and MVV-LVA move ordering across three difficulty levels (800, 1300, and 2000 Elo).
- **Stockfish 10 WASM analysis (`apps/frontend/src/services/analysis/StockfishBridge.ts`):** Loads `/stockfish/stockfish.js` directly from `public/stockfish/` inside a Web Worker to avoid Next.js 14 bundler conflicts with WASM assets. Evaluation requests pass through a sequential Promise mutex queue (`activeQueue`) with `AbortSignal` cancellation and a 12-second initialization fallback.
- **Position memoization and opening book (`AnalysisEngine.ts`):** Caches evaluations by the first four FEN fields (`getPositionKey`) so transpositions and repeated reviews do not recompute identical positions. Standard opening moves in plies 1–8 bypass false-positive blunder flags via a lookup set.
- **Move classification and accuracy (`MoveClassificationService.ts`):** Computes Centipawn Loss (`CPL = max(0, evalBefore - evalAfter)` from the mover's perspective), assigns six labels (`BEST` at 0, `EXCELLENT` ≤ 20, `GOOD` ≤ 50, `INACCURACY` ≤ 100, `MISTAKE` ≤ 200, `BLUNDER` > 200), and maps each move to an accuracy score in the 0–100 range:

```text
Accuracy = 100 * exp(-0.005 * CPL)
```

Live move evaluations can be shared between opponents over Socket.IO (`share_move_analysis` / `sync_move_analysis`) and persisted to MongoDB via `POST /api/v1/matches/:id/analysis`.

## 4. Machine learning profiling and recommendation pipeline

The ML subsystem (`apps/backend/src/modules/ml/`) is implemented in TypeScript inside the backend rather than as a separate Python service. This keeps deployment to a single Node.js runtime while running fast vector math over small per-player feature sets.

```mermaid
flowchart LR
  Match["Analyzed Match (CPL + move telemetry)"] --> Extract["GameFeatureService (8 features)"]
  Extract --> Agg["PlayerFeatureAggregator (rolling window)"]
  Agg --> Scaler["StandardScaler (z-score)"]
  Scaler --> KM["K-Means (k = 4, persisted in MLModel)"]
  Agg --> Weak["WeaknessAnalyzer (phase scores & penalty)"]
  KM --> Profile["PlayerProfile (MongoDB)"]
  Weak --> Profile
  Profile --> Rec["RecommendationService (Elo-matched puzzles)"]
```

### Feature vector (8 dimensions)

Each analyzed game produces a `PlayerFeatureVector` for White and Black:

1. `openingCpl` (moves 1–10)
2. `middlegameCpl` (moves 11–30)
3. `endgameCpl` (moves > 30)
4. `openingBlunderRate`
5. `middlegameBlunderRate`
6. `endgameBlunderRate`
7. `timePressureBlunderRate` (blunders made with under 30 seconds remaining)
8. `averageThinkingTimeMs`

### Clustering, cold-start bootstrap, and diagnosis

- **Cold-start bootstrap:** On first request, if no active `MLModel` document exists in MongoDB, `MLModelService.trainBootstrapModel()` generates 120 synthetic profiles (30 per cluster), fits `StandardScaler` and `KMeans` (`k = 4`), records the Silhouette score and inertia, and saves the centroids and scaler parameters as the active model.
- **Style clusters:** Players are mapped to four style groups: Aggressive (`Tiến công`), Balanced (`Toàn diện`), Volatile (`Đột biến`), and Defensive (`Phòng thủ`). Profiles carry a reliability tier (`INSUFFICIENT_DATA`, `PRELIMINARY`, `USABLE`, `STABLE`) based on games and moves analyzed.
- **Weakness scoring and puzzle matching:** `WeaknessAnalyzer` converts phase CPL into 0–100 scores, applies weighted penalties (`opening: 0.7 * cpl + 200 * blunderRate`, `middlegame: 0.8 * cpl + 220 * blunderRate`, `endgame: 0.9 * cpl + 250 * blunderRate`), and selects the weakest phase. `RecommendationService` queries `PuzzleModel` within `[userElo - 150, userElo + 250]` (with a fallback query when fewer than `limit` puzzles match).

## 5. Data model and REST API surface

### MongoDB collections

| Collection / Model | Primary fields | Indexes |
|---|---|---|
| `User` (`user.model.ts`) | `email`, `name`, `username`, `passwordHash`, `avatarUrl`, `eloRating` (default 1200), `wins`, `losses`, `draws`, `totalGames`, `role` (`USER`/`ADMIN`) | `email` (unique), `eloRating` (desc) |
| `Match` (`match.model.ts`) | `whitePlayer`, `blackPlayer`, `whiteUserId`, `blackUserId`, `gameMode` (`PV_AI`/`PVP_RATED`/`PVP_CUSTOM`/`TOURNAMENT`), `winnerColor`, `endReason`, `isRated`, `isArmageddon`, `moves`, `moveTelemetry`, `pgn`, `finalFen`, `timeControl`, `analysis` | `whitePlayer`, `blackPlayer`, `whiteUserId`, `blackUserId`, `roomId`, `tournamentId` |
| `Tournament` (`tournament.model.ts`) | `tournamentId`, `code` (6-char uppercase), `hostUserId`, `size` (`4`/`8`), `status`, `players[]`, `rounds[]`, `championId`, `roundBreakUntil` | `tournamentId` (unique), `code` (unique), compound `players.userId + status + createdAt` |
| `Puzzle` (`puzzle.model.ts`) | `puzzleId`, `title`, `description`, `difficulty`, `rating`, `fen`, `turn`, `solution[]`, `hint` | `puzzleId` (unique) |
| `PlayerProfile` (`player-profile.model.ts`) | `userId`, `gamesAnalyzed`, `movesAnalyzed`, `featureVector`, `reliabilityStatus`, `clusterId`, `clusterLabel`, `weakestPhase`, `weaknessScore`, `modelVersion` | `userId` (unique), `user`, `username` |
| `MLModel` (`ml-model.model.ts`) | `modelVersion`, `algorithm`, `k`, `centroids`, `scaler`, `silhouetteScore`, `inertia`, `clusterLabels`, `isCurrentActive` | `isCurrentActive` |

### REST API endpoints

Interactive Swagger UI is mounted at `/api/docs` (with `/api` redirecting to `/api/docs`).

| Prefix | Endpoints | Auth |
|---|---|---|
| `/api/v1/health` | `GET /` | Public |
| `/api/v1/auth` | `POST /register`, `POST /login`, `POST /demo`, `POST /google`, `POST /refresh`, `POST /logout`, `GET /me` | Public (except `GET /me`: JWT) |
| `/api/v1/users` | `GET /leaderboard` | Public |
| `/api/v1/matches` | `GET /me` (JWT), `GET /:id` (optional JWT), `POST /:id/analysis` (optional JWT) | Mixed |
| `/api/v1/tournaments` | `POST /` (JWT), `GET /me` (JWT), `GET /:idOrCode` (public) | Mixed |
| `/api/v1/puzzles` (alias `/api/puzzles`) | `GET /` (public), `POST /seed` (JWT + `ADMIN` role) | Mixed |
| `/api/v1/ml` | `GET /profile/me` (JWT), `POST /profile/recompute` (JWT), `GET /profile/:userIdOrUsername` (optional JWT), `GET /recommendations/puzzles` (JWT), `GET /recommendations/puzzles/:userIdOrUsername` (optional JWT) | Mixed |

## 6. Authentication and security model

- **Dual-token JWT:** `AuthService` signs a 2-hour `accessToken` (Bearer header, long enough to survive mid-match socket reconnects) and a 7-day `refreshToken` stored in an `httpOnly` cookie (`secure: true` and `sameSite: 'none'` in production behind `app.set('trust proxy', 1)` for split-domain HTTPS deploys; `sameSite: 'lax'` in development). On page reload, `useAuthSession` silently rotates expired access tokens via `POST /api/v1/auth/refresh`.
- **Google OAuth 2.0:** `POST /api/v1/auth/google` supports both Google ID token verification via `google-auth-library` (against `GOOGLE_CLIENT_ID`) and OAuth access-token userinfo lookup.
- **One-click demo account:** `POST /api/v1/auth/demo` lazily seeds a demo player (`demo@chess-online.dev`) with 6 pre-analyzed rated matches, tactical puzzles, and a `STABLE` ML profile so reviewers can inspect history, Stockfish reports, and the 8-axis radar chart immediately.
- **Password hashing:** Local passwords are hashed with `bcryptjs` (10 salt rounds).
- **Zero-trust socket authentication:** `register_user`, `join_queue`, and tournament handlers verify JWT tokens via `verifySocketToken` and read authoritative usernames and Elo ratings from MongoDB rather than trusting client payloads. Unrated friend rooms still allow `guest_*` players.
- **CORS allowlist:** `apps/backend/src/config/cors.ts` shares one origin allowlist across Express and Socket.IO, reading comma-separated origins from `CLIENT_URL` in production while permitting localhost and Capacitor origins in development.

## 7. Cross-platform readiness (desktop, mobile web, and Android)

The codebase keeps strict HTTP + WebSocket boundaries between `apps/frontend` and `apps/backend`:

- All API and socket endpoints read from environment configuration (`NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SOCKET_URL`) via `apps/frontend/src/utils/apiUrl.ts`.
- Move validation, clock management, Elo updates, and ML inference live on the backend, so a future Android wrapper (Capacitor/TWA) or native mobile client can reuse the same REST and Socket.IO contracts without duplicating business logic.
- `apps/frontend/public/manifest.json` enables standalone PWA installation on Android Chrome, and `ChessBoard.tsx` applies `touch-action: none` to prevent page scrolling during piece drags.
- Stockfish WASM and the Negamax bot run inside standard browser Web Workers, which execute on both desktop and mobile browsers without native bindings.

## 8. Known trade-offs and scaling path

1. **In-memory room state:** `activeRooms`, `socketToRoom`, and `userSockets` live in single-process Node.js memory. Horizontal scaling across multiple backend instances will require a Redis adapter for Socket.IO and externalized room state.
2. **Cross-site cookies in split-domain deploys:** Implemented per `DEC-009` — `app.set('trust proxy', 1)` is enabled in `apps/backend/src/app.ts` and `AuthController` sets `sameSite: 'none'` with `secure: true` on the `httpOnly` `refreshToken` cookie when `NODE_ENV === 'production'` (`sameSite: 'lax'` in development). Split-domain deployments (for example Vercel + Render) must run over HTTPS and permit cross-site cookies for silent refresh to succeed.
3. **Bootstrap ML dataset:** Until real analyzed match volume grows in production, K-Means centroids initialize from the 120-sample synthetic dataset and can be retrained periodically on aggregated player vectors.
