import dotenv from 'dotenv';
dotenv.config();

import express, { Application, Request, Response } from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import swaggerUi from 'swagger-ui-express';
import { swaggerDocument } from './config/swagger';
import { isOriginAllowed } from './config/cors';
import { requestLogger } from './middlewares/logger';
import { globalErrorHandler } from './middlewares/errorHandler';
import authRoutes from './modules/auth/auth.routes';
import userRoutes from './modules/user/user.routes';
import matchRoutes from './modules/match/match.routes';
import healthRoutes from './modules/health/health.routes';
import puzzleRoutes from './modules/puzzle/puzzle.routes';
import tournamentRoutes from './modules/tournament/tournament.routes';
import mlRoutes from './modules/ml/ml.routes';
import { ApiResponse } from './utils/apiResponse';

const app: Application = express();
// Trust first reverse proxy (Render/Railway/Nginx) so HTTPS secure cookies work in production
app.set('trust proxy', 1);

// Global Middlewares
app.use(
  cors({
    origin: (origin, callback) => {
      if (isOriginAllowed(origin)) {
        return callback(null, true);
      }
      return callback(new Error(`Origin ${origin} is not allowed by CORS`));
    },
    credentials: true,
  })
);
app.use(cookieParser()); // Middleware bóc tách Cookie an toàn
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(requestLogger);

// 1. GẮN CÁC ROUTE API TRƯỚC (Prefix /api/v1)
app.use('/api/v1', healthRoutes);
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/users', userRoutes);
app.use('/api/v1/matches', matchRoutes);
app.use('/api/v1/puzzles', puzzleRoutes);
app.use('/api/v1/tournaments', tournamentRoutes);
app.use('/api/v1/ml', mlRoutes);
app.use('/api/puzzles', puzzleRoutes);

// 2. GẮN CỔNG TÀI LIỆU SWAGGER UI TẠI /api/docs VÀ REDIRECT /api -> /api/docs
const swaggerCustomOptions = {
  customSiteTitle: 'Chess Online API Documentation',
  customCss: `
    .swagger-ui .topbar { display: none }
    .swagger-ui .info { margin: 20px 0; }
    .swagger-ui .info .title { color: #db2777; font-weight: 800; }
    .swagger-ui .scheme-container { background: #fdf2f8; padding: 15px; border-radius: 12px; }
  `,
};

app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(swaggerDocument, swaggerCustomOptions));
app.get('/api', (req: Request, res: Response) => {
  res.redirect('/api/docs');
});

// Unhandled Route Handler (404)
app.use('*', (req: Request, res: Response) => {
  return ApiResponse.error(
    res,
    `API route ${req.originalUrl} not found. See /api/docs for available endpoints.`,
    404
  );
});

// Global Error Handler Middleware
app.use(globalErrorHandler);

export default app;
