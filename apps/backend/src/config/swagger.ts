export const swaggerDocument = {
  openapi: '3.0.0',
  info: {
    title: 'Chess Online Platform API Specification',
    version: '1.3.0',
    description: `
### Chess Online — REST API Specification
OpenAPI documentation for the **Chess Online** real-time chess and ML player-profiling backend.

#### Authentication model (Dual-Token JWT)
- **AccessToken:** 2-hour JWT sent via \`Authorization: Bearer <token>\`.
- **RefreshToken:** 7-day JWT stored in an \`httpOnly\` cookie (\`SameSite=None; Secure=true\` in production behind \`trust proxy\`; \`SameSite=Lax\` in development), rotated via \`POST /api/v1/auth/refresh\`.

#### Real-time gameplay
Live matches, Elo matchmaking, private friend rooms, and knockout tournaments run over Socket.IO on the same HTTP server. See \`livrables/ARCHITECTURE.md\` for the full WebSocket event contract.
    `,
  },
  servers: [
    {
      url: 'http://localhost:5000',
      description: 'Local Development Server',
    },
  ],
  tags: [
    { name: 'System & Health', description: 'Server uptime and MongoDB connectivity check' },
    { name: 'Auth', description: 'Email/password authentication, Google OAuth 2.0, and JWT rotation' },
    { name: 'Users', description: 'Player rankings and Elo leaderboard' },
    { name: 'Matches', description: 'Match history, match detail lookup, and Stockfish analysis persistence' },
    { name: 'Tournaments', description: '4-player and 8-player knockout tournament management' },
    { name: 'Puzzles', description: 'Tactical chess puzzles and admin seeding' },
    { name: 'Machine Learning', description: 'K-Means style profiling, weakness diagnosis, and puzzle recommendations' },
  ],
  paths: {
    '/api/v1/health': {
      get: {
        tags: ['System & Health'],
        summary: 'Check server and database health',
        responses: {
          200: { description: 'Backend and MongoDB are healthy' },
        },
      },
    },
    '/api/v1/auth/register': {
      post: {
        tags: ['Auth'],
        summary: 'Register a new player account',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['name', 'email', 'password'],
                properties: {
                  name: { type: 'string', example: 'Magnus' },
                  email: { type: 'string', example: 'player@example.com' },
                  password: { type: 'string', example: 'chess@2026' },
                },
              },
            },
          },
        },
        responses: {
          201: { description: 'Account created; returns accessToken and sets httpOnly refreshToken cookie' },
          400: { description: 'Email already registered or missing required fields' },
        },
      },
    },
    '/api/v1/auth/login': {
      post: {
        tags: ['Auth'],
        summary: 'Sign in with email and password',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email', 'password'],
                properties: {
                  email: { type: 'string', example: 'demo@chess-online.dev' },
                  password: { type: 'string', example: 'DemoChess2026!' },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Signed in; returns accessToken and sets httpOnly refreshToken cookie' },
          401: { description: 'Invalid email or password' },
        },
      },
    },
    '/api/v1/auth/demo': {
      post: {
        tags: ['Auth'],
        summary: 'One-click sign-in to seeded recruiter demo account',
        description: 'Lazily seeds a demo player with 6 pre-analyzed rated matches, tactical puzzles, and a STABLE ML profile, then returns JWT tokens.',
        responses: {
          200: { description: 'Demo account signed in; returns accessToken and sets httpOnly refreshToken cookie' },
        },
      },
    },
    '/api/v1/auth/google': {
      post: {
        tags: ['Auth'],
        summary: 'Sign in with Google OAuth 2.0',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['idToken'],
                properties: {
                  idToken: { type: 'string', description: 'Google ID token or OAuth access token' },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Google sign-in succeeded' },
          400: { description: 'Invalid Google token' },
        },
      },
    },
    '/api/v1/auth/refresh': {
      post: {
        tags: ['Auth'],
        summary: 'Rotate refresh token and issue a new access token',
        responses: {
          200: { description: 'New accessToken issued' },
          401: { description: 'Missing, invalid, or expired refreshToken' },
        },
      },
    },
    '/api/v1/auth/logout': {
      post: {
        tags: ['Auth'],
        summary: 'Clear refreshToken cookie and end session',
        responses: {
          200: { description: 'Signed out' },
        },
      },
    },
    '/api/v1/auth/me': {
      get: {
        tags: ['Auth'],
        summary: 'Get authenticated player profile',
        security: [{ BearerAuth: [] }],
        responses: {
          200: { description: 'Current user details' },
          401: { description: 'Unauthorized' },
        },
      },
    },
    '/api/v1/users/leaderboard': {
      get: {
        tags: ['Users'],
        summary: 'Fetch Elo leaderboard',
        responses: {
          200: { description: 'Top players sorted by Elo rating descending' },
        },
      },
    },
    '/api/v1/matches/me': {
      get: {
        tags: ['Matches'],
        summary: 'Get match history for the authenticated player',
        security: [{ BearerAuth: [] }],
        responses: {
          200: { description: 'List of matches played by the current user' },
          401: { description: 'Unauthorized' },
        },
      },
    },
    '/api/v1/matches/{id}': {
      get: {
        tags: ['Matches'],
        summary: 'Get match details and stored analysis by match ID',
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
        ],
        responses: {
          200: { description: 'Match record with moves, PGN, telemetry, and analysis' },
          404: { description: 'Match not found' },
        },
      },
    },
    '/api/v1/matches/{id}/analysis': {
      post: {
        tags: ['Matches'],
        summary: 'Persist client-side Stockfish analysis for a match',
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
        ],
        responses: {
          200: { description: 'Analysis saved and player ML features extracted' },
        },
      },
    },
    '/api/v1/tournaments': {
      post: {
        tags: ['Tournaments'],
        summary: 'Create a 4-player or 8-player knockout tournament',
        security: [{ BearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  size: { type: 'integer', enum: [4, 8], example: 4 },
                },
              },
            },
          },
        },
        responses: {
          201: { description: 'Tournament lobby created with 6-character code' },
          401: { description: 'Unauthorized' },
        },
      },
    },
    '/api/v1/tournaments/me': {
      get: {
        tags: ['Tournaments'],
        summary: 'List tournaments joined by the authenticated player',
        security: [{ BearerAuth: [] }],
        responses: {
          200: { description: 'Tournament history' },
          401: { description: 'Unauthorized' },
        },
      },
    },
    '/api/v1/tournaments/{idOrCode}': {
      get: {
        tags: ['Tournaments'],
        summary: 'Fetch tournament bracket by tournament ID or 6-character code',
        parameters: [
          { name: 'idOrCode', in: 'path', required: true, schema: { type: 'string' } },
        ],
        responses: {
          200: { description: 'Tournament details and rounds' },
          404: { description: 'Tournament not found' },
        },
      },
    },
    '/api/v1/puzzles': {
      get: {
        tags: ['Puzzles'],
        summary: 'List tactical puzzles',
        responses: {
          200: { description: 'Array of puzzles sorted by difficulty/rating' },
        },
      },
    },
    '/api/v1/puzzles/seed': {
      post: {
        tags: ['Puzzles'],
        summary: 'Seed tactical puzzles (ADMIN only)',
        security: [{ BearerAuth: [] }],
        responses: {
          200: { description: 'Puzzles seeded' },
          403: { description: 'Admin role required' },
        },
      },
    },
    '/api/v1/ml/profile/me': {
      get: {
        tags: ['Machine Learning'],
        summary: 'Get ML playing style profile and weakness diagnosis for the current user',
        security: [{ BearerAuth: [] }],
        responses: {
          200: { description: '8-feature profile, K-Means style cluster, and weakness analysis' },
          401: { description: 'Unauthorized' },
        },
      },
    },
    '/api/v1/ml/profile/recompute': {
      post: {
        tags: ['Machine Learning'],
        summary: 'Recompute ML player profile from analyzed matches',
        security: [{ BearerAuth: [] }],
        responses: {
          200: { description: 'Profile recomputed' },
          401: { description: 'Unauthorized' },
        },
      },
    },
    '/api/v1/ml/profile/{userIdOrUsername}': {
      get: {
        tags: ['Machine Learning'],
        summary: 'Get ML profile by user ID or username',
        parameters: [
          { name: 'userIdOrUsername', in: 'path', required: true, schema: { type: 'string' } },
        ],
        responses: {
          200: { description: 'Player ML profile' },
        },
      },
    },
    '/api/v1/ml/recommendations/puzzles': {
      get: {
        tags: ['Machine Learning'],
        summary: 'Get Elo- and weakness-matched puzzle recommendations for the current user',
        security: [{ BearerAuth: [] }],
        responses: {
          200: { description: 'Personalized puzzle recommendations' },
          401: { description: 'Unauthorized' },
        },
      },
    },
    '/api/v1/ml/recommendations/puzzles/{userIdOrUsername}': {
      get: {
        tags: ['Machine Learning'],
        summary: 'Get puzzle recommendations by user ID or username',
        parameters: [
          { name: 'userIdOrUsername', in: 'path', required: true, schema: { type: 'string' } },
        ],
        responses: {
          200: { description: 'Personalized puzzle recommendations' },
        },
      },
    },
  },
  components: {
    securitySchemes: {
      BearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description: 'Provide the AccessToken returned by /api/v1/auth/login or /register.',
      },
    },
  },
};
