/**
 * StockfishBridge - Quản lý giao tiếp UCI với Stockfish Worker
 */

export interface StockfishEvalResult {
  bestMoveUci: string;
  evalBest: number; // Centipawn (hoặc mapped mate score) theo góc nhìn bên đang đi
}

export interface EvaluateFenOptions {
  depth?: number;
  movetimeMs?: number;
  timeoutMs?: number;
  abortSignal?: AbortSignal;
}

export class StockfishBridge {
  private worker: Worker | null = null;
  private isReady: boolean = false;
  private readyPromise: Promise<void> | null = null;
  private initTimer: ReturnType<typeof setTimeout> | null = null;
  private initCleanup?: () => void;
  private activeQueue: Promise<any> = Promise.resolve();
  private activeReject?: (err: Error, immediate?: boolean) => void;

  constructor() {
    if (typeof window !== 'undefined' && typeof Worker !== 'undefined') {
      try {
        // Tải trực tiếp từ public/stockfish/stockfish.js để tránh lỗi bundler Next.js 14
        this.worker = new Worker('/stockfish/stockfish.js');
        this.readyPromise = this.initEngine();
      } catch (err) {
        console.warn('StockfishBridge: Không thể tạo Web Worker Stockfish:', err);
        this.worker = null;
      }
    }
  }

  public isAvailable(): boolean {
    return this.worker !== null;
  }

  private initEngine(): Promise<void> {
    return new Promise((resolve) => {
      if (!this.worker) {
        resolve();
        return;
      }

      const worker = this.worker;
      let settled = false;

      const finish = (markReady: boolean) => {
        if (settled) return;
        settled = true;
        if (this.initTimer) {
          clearTimeout(this.initTimer);
          this.initTimer = null;
        }
        this.initCleanup = undefined;
        if (markReady) {
          this.isReady = true;
        }
        worker.removeEventListener('message', handler);
        resolve();
      };

      const handler = (e: MessageEvent) => {
        const line = typeof e.data === 'string' ? e.data : '';
        if (line.includes('uciok') || line.includes('readyok')) {
          finish(true);
        }
      };

      this.initCleanup = () => finish(false);
      worker.addEventListener('message', handler);
      worker.postMessage('uci');
      worker.postMessage('isready');

      // Timeout dự phòng 12 giây để tải và biên dịch WebAssembly
      this.initTimer = setTimeout(() => {
        finish(true);
      }, 12000);
    });
  }

  /**
   * Đánh giá 1 thế cờ FEN bằng Stockfish với hàng đợi tuần tự (Mutex Queue)
   * Tương thích cả cú pháp cũ (fen, depth, abortSignal) và cú pháp mới (fen, options)
   */
  public async evaluateFen(
    fen: string,
    optionsOrDepth: number | EvaluateFenOptions = 10,
    legacyAbortSignal?: AbortSignal
  ): Promise<StockfishEvalResult> {
    const opts: EvaluateFenOptions =
      typeof optionsOrDepth === 'number'
        ? { depth: optionsOrDepth, abortSignal: legacyAbortSignal }
        : optionsOrDepth;

    return new Promise<StockfishEvalResult>((resolve, reject) => {
      this.activeQueue = this.activeQueue
        .catch(() => {})
        .then(() => this.executeEvaluateFen(fen, opts))
        .then(resolve, reject);
    });
  }

  /**
   * Thực thi đánh giá đơn lẻ bên trong hàng đợi tuần tự
   */
  private async executeEvaluateFen(
    fen: string,
    opts: EvaluateFenOptions
  ): Promise<StockfishEvalResult> {
    if (!this.worker) {
      throw new Error('Stockfish Worker không khả dụng');
    }

    if (this.readyPromise) {
      await this.readyPromise;
    }

    if (!this.worker) {
      throw new Error('Worker terminated');
    }

    const { depth = 10, movetimeMs, timeoutMs = 5000, abortSignal } = opts;

    if (abortSignal?.aborted) {
      throw new Error('Analysis aborted');
    }

    const worker = this.worker;

    return new Promise<StockfishEvalResult>((resolve, reject) => {
      let currentCp = 0;
      let currentMate: number | null = null;
      let bestMoveUci = '';
      let isCompleted = false;

      const cleanup = () => {
        if (isCompleted) return;
        isCompleted = true;
        this.activeReject = undefined;
        clearTimeout(safetyTimer);
        worker.removeEventListener('message', messageHandler);
        worker.removeEventListener('error', onError);
        if (abortSignal) {
          abortSignal.removeEventListener('abort', onAbort);
        }
      };

      // Rào chắn đồng bộ UCI Barrier: xả sạch buffer trước khi nhường luồng cho request tiếp theo
      const drainAndReject = (err: Error, immediate = false) => {
        cleanup();
        if (immediate) {
          reject(err);
          return;
        }

        let drainTimer: ReturnType<typeof setTimeout> | null = null;
        let drainSettled = false;

        const finishDrain = (rejectErr: Error) => {
          if (drainSettled) return;
          drainSettled = true;
          if (drainTimer) {
            clearTimeout(drainTimer);
            drainTimer = null;
          }
          worker.removeEventListener('message', drainHandler);
          this.activeReject = undefined;
          reject(rejectErr);
        };

        const drainHandler = (e: MessageEvent) => {
          const line = typeof e.data === 'string' ? e.data : '';
          // readyok bảo đảm Stockfish đã hoàn thành xả bestmove từ lệnh stop
          if (line.includes('readyok')) {
            finishDrain(err);
          }
        };

        // Allow terminate() to cancel an in-progress drain immediately
        this.activeReject = (termErr: Error) => finishDrain(termErr);

        drainTimer = setTimeout(() => {
          finishDrain(err);
        }, 400);

        worker.addEventListener('message', drainHandler);
        try {
          worker.postMessage('stop');
          worker.postMessage('isready');
        } catch (e) {
          finishDrain(err);
        }
      };

      this.activeReject = drainAndReject;

      const safetyTimer = setTimeout(() => {
        drainAndReject(new Error('Evaluation timeout'));
      }, timeoutMs);

      const onAbort = () => {
        drainAndReject(new Error('Analysis aborted'));
      };

      const onError = (e: ErrorEvent) => {
        drainAndReject(new Error(`Worker error: ${e.message}`));
      };

      const messageHandler = (e: MessageEvent) => {
        const line = typeof e.data === 'string' ? e.data : '';

        // Bắt điểm mate: info ... score mate (-?\d+)
        const mateMatch = line.match(/score mate (-?\d+)/);
        if (mateMatch) {
          currentMate = parseInt(mateMatch[1], 10);
        } else {
          // Bắt điểm centipawn: ưu tiên điểm chính xác, fallback sang bound nếu chưa có
          const cpMatch = line.match(/score cp (-?\d+)/);
          if (cpMatch) {
            if (!line.includes('upperbound') && !line.includes('lowerbound')) {
              currentCp = parseInt(cpMatch[1], 10);
              currentMate = null;
            } else if (currentCp === 0 && currentMate === null) {
              currentCp = parseInt(cpMatch[1], 10);
            }
          }
        }

        // Bắt bestmove: hỗ trợ cả bestmove thường và bestmove (none) / 0000 khi hết ván, hỗ trợ phong cấp in hoa
        const bestMoveMatch = line.match(/^bestmove\s+(\(none\)|0000|[a-h][1-8][a-h][1-8][qrbnQRBN]?)/im);
        if (bestMoveMatch) {
          const rawMove = bestMoveMatch[1].toLowerCase();
          cleanup();

          if (rawMove === '(none)' || rawMove === '0000') {
            bestMoveUci = '(none)';
            let evalBest = currentCp;
            if (currentMate !== null) {
              evalBest = Math.sign(currentMate) * (10000 - Math.min(Math.abs(currentMate), 50) * 10);
            }
            resolve({
              bestMoveUci,
              evalBest,
            });
            return;
          }

          bestMoveUci = rawMove;
          let evalBest = currentCp;
          if (currentMate !== null) {
            evalBest = Math.sign(currentMate) * (10000 - Math.min(Math.abs(currentMate), 50) * 10);
          }

          resolve({
            bestMoveUci,
            evalBest,
          });
        }
      };

      if (abortSignal) {
        abortSignal.addEventListener('abort', onAbort);
      }

      worker.addEventListener('message', messageHandler);
      worker.addEventListener('error', onError);
      worker.postMessage(`position fen ${fen}`);
      if (movetimeMs && movetimeMs > 0) {
        worker.postMessage(`go depth ${depth} movetime ${movetimeMs}`);
      } else {
        worker.postMessage(`go depth ${depth}`);
      }
    });
  }

  /**
   * Dọn dẹp và giải phóng tài nguyên Worker
   */
  public terminate(): void {
    const worker = this.worker;
    this.worker = null;
    this.isReady = false;

    if (this.initTimer) {
      clearTimeout(this.initTimer);
      this.initTimer = null;
    }
    if (this.initCleanup) {
      this.initCleanup();
    }
    if (this.activeReject) {
      try {
        this.activeReject(new Error('Worker terminated'), true);
      } catch (e) {
        // ignore
      }
      this.activeReject = undefined;
    }
    if (worker) {
      try {
        worker.postMessage('quit');
        worker.terminate();
      } catch (e) {
        // ignore
      }
    }
  }
}
