import type { DifficultyConfig, EngineAnalysis, EngineLine, PlayerColor } from '../types/chess';
import { uciPvToSan } from './chessHelpers';
import { parseBestMoveLine, parseUciInfoLine } from './uciParser';

type EngineStatus = 'idle' | 'loading' | 'ready' | 'error';

interface PendingBestMove {
  id: number;
  resolve: (bestMove: string | null) => void;
}

interface ActiveAnalysis {
  id: number;
  fen: string;
  sideToMove: PlayerColor;
  linesByMultipv: Map<number, EngineLine>;
  maxDepth: number;
  onUpdate: (analysis: EngineAnalysis) => void;
}

const WORKER_URL = '/stockfish/stockfish-18-lite-single.js';

export class StockfishEngine {
  private worker: Worker | null = null;
  private status: EngineStatus = 'idle';
  private initPromise: Promise<void> | null = null;
  private readyWaiters: Array<() => void> = [];
  private searchCounter = 0;
  private activeSearchId = 0;
  private pendingBestMove: PendingBestMove | null = null;
  private activeAnalysis: ActiveAnalysis | null = null;
  private statusListeners = new Set<(status: EngineStatus, error?: string) => void>();
  private lastError: string | undefined;

  onStatusChange(listener: (status: EngineStatus, error?: string) => void): () => void {
    this.statusListeners.add(listener);
    listener(this.status, this.lastError);
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  private setStatus(status: EngineStatus, error?: string) {
    this.status = status;
    this.lastError = error;
    for (const listener of this.statusListeners) {
      listener(status, error);
    }
  }

  async init(): Promise<void> {
    if (this.status === 'ready' && this.worker) return;
    if (this.initPromise) return this.initPromise;

    this.setStatus('loading');
    this.initPromise = new Promise<void>((resolve, reject) => {
      try {
        const worker = new Worker(WORKER_URL);
        this.worker = worker;

        let uciOkReceived = false;
        const timeoutId = window.setTimeout(() => {
          if (!uciOkReceived) {
            const msg = 'Stockfish WASM timed out during initialization.';
            this.setStatus('error', msg);
            reject(new Error(msg));
          }
        }, 20000);

        worker.onmessage = (event: MessageEvent<unknown>) => {
          const raw = typeof event.data === 'string' ? event.data : '';
          if (!raw) return;

          const lines = raw.split(/\r?\n/);
          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed) continue;

            if (trimmed === 'uciok' && !uciOkReceived) {
              uciOkReceived = true;
              worker.postMessage('isready');
              continue;
            }

            if (trimmed === 'readyok') {
              if (this.status !== 'ready') {
                window.clearTimeout(timeoutId);
                this.setStatus('ready');
                resolve();
              }
              const waiters = this.readyWaiters.splice(0, this.readyWaiters.length);
              waiters.forEach((fn) => fn());
              continue;
            }

            this.handleEngineLine(trimmed);
          }
        };

        worker.onerror = (err) => {
          window.clearTimeout(timeoutId);
          const msg = err.message || 'Stockfish worker failed to load.';
          this.setStatus('error', msg);
          reject(new Error(msg));
        };

        worker.postMessage('uci');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to start Stockfish worker.';
        this.setStatus('error', msg);
        reject(new Error(msg));
      }
    });

    return this.initPromise;
  }

  private handleEngineLine(line: string) {
    if (this.activeAnalysis && this.activeAnalysis.id === this.activeSearchId) {
      const parsed = parseUciInfoLine(line, this.activeAnalysis.sideToMove);
      if (parsed && parsed.pvUci.length > 0) {
        const pvSan = uciPvToSan(this.activeAnalysis.fen, parsed.pvUci, 8);
        if (pvSan.length > 0) {
          const engineLine: EngineLine = {
            multipv: parsed.multipv,
            depth: parsed.depth,
            scoreType: parsed.scoreType,
            score: parsed.score,
            pvUci: parsed.pvUci,
            pvSan,
            bestMoveUci: parsed.pvUci[0],
          };
          this.activeAnalysis.linesByMultipv.set(parsed.multipv, engineLine);
          this.activeAnalysis.maxDepth = Math.max(this.activeAnalysis.maxDepth, parsed.depth);

          const sortedLines = Array.from(this.activeAnalysis.linesByMultipv.values()).sort(
            (a, b) => a.multipv - b.multipv
          );

          this.activeAnalysis.onUpdate({
            fen: this.activeAnalysis.fen,
            depth: this.activeAnalysis.maxDepth,
            lines: sortedLines,
            isSearching: true,
          });
        }
        return;
      }

      const best = parseBestMoveLine(line);
      if (best !== null || line.startsWith('bestmove ')) {
        const current = this.activeAnalysis;
        const sortedLines = Array.from(current.linesByMultipv.values()).sort(
          (a, b) => a.multipv - b.multipv
        );
        current.onUpdate({
          fen: current.fen,
          depth: current.maxDepth,
          lines: sortedLines,
          isSearching: false,
        });
        this.activeAnalysis = null;
        return;
      }
    }

    if (this.pendingBestMove && this.pendingBestMove.id === this.activeSearchId) {
      if (line.startsWith('bestmove ')) {
        const best = parseBestMoveLine(line);
        const pending = this.pendingBestMove;
        this.pendingBestMove = null;
        pending.resolve(best);
      }
    }
  }

  private send(cmd: string) {
    this.worker?.postMessage(cmd);
  }

  private waitReady(): Promise<void> {
    if (!this.worker) return Promise.resolve();
    return new Promise<void>((resolve) => {
      this.readyWaiters.push(resolve);
      this.send('isready');
    });
  }

  stop() {
    this.searchCounter += 1;
    this.activeSearchId = this.searchCounter;

    if (this.pendingBestMove) {
      const pending = this.pendingBestMove;
      this.pendingBestMove = null;
      pending.resolve(null);
    }
    this.activeAnalysis = null;

    if (this.worker && this.status === 'ready') {
      this.send('stop');
    }
  }

  async getBestMove(
    fen: string,
    difficulty: DifficultyConfig,
    minPaceMs = 350
  ): Promise<string | null> {
    await this.init();
    if (!this.worker) return null;

    const myId = ++this.searchCounter;
    this.activeSearchId = myId;
    this.activeAnalysis = null;
    if (this.pendingBestMove) {
      this.pendingBestMove.resolve(null);
      this.pendingBestMove = null;
    }

    const startedAt = performance.now();
    this.send('stop');
    await this.waitReady();
    if (this.activeSearchId !== myId) return null;

    this.send('setoption name MultiPV value 1');
    this.send(`setoption name Skill Level value ${difficulty.skillLevel}`);
    if (difficulty.limitStrength && difficulty.uciElo) {
      this.send('setoption name UCI_LimitStrength value true');
      this.send(`setoption name UCI_Elo value ${difficulty.uciElo}`);
    } else {
      this.send('setoption name UCI_LimitStrength value false');
    }
    await this.waitReady();
    if (this.activeSearchId !== myId) return null;

    this.send(`position fen ${fen}`);

    const movePromise = new Promise<string | null>((resolve) => {
      this.pendingBestMove = { id: myId, resolve };
    });

    if (difficulty.depth && difficulty.depth <= 10) {
      this.send(`go depth ${difficulty.depth} movetime ${difficulty.moveTimeMs}`);
    } else {
      this.send(`go movetime ${difficulty.moveTimeMs}`);
    }

    const bestMove = await movePromise;
    if (this.activeSearchId !== myId || !bestMove) return null;

    // Subtle natural pacing (~350ms minimum) so AI moves don't teleport instantaneously
    const elapsed = performance.now() - startedAt;
    const remaining = minPaceMs - elapsed;
    if (remaining > 0) {
      await new Promise<void>((r) => window.setTimeout(r, remaining));
    }

    if (this.activeSearchId !== myId) return null;
    return bestMove;
  }

  async analyzePosition(
    fen: string,
    onUpdate: (analysis: EngineAnalysis) => void,
    options: { multiPv?: number; depth?: number } = {}
  ): Promise<void> {
    await this.init();
    if (!this.worker) return;

    const multiPv = options.multiPv ?? 3;
    const targetDepth = options.depth ?? 18;

    const myId = ++this.searchCounter;
    this.activeSearchId = myId;
    if (this.pendingBestMove) {
      this.pendingBestMove.resolve(null);
      this.pendingBestMove = null;
    }

    const sideToMove: PlayerColor = fen.split(' ')[1] === 'b' ? 'b' : 'w';
    this.activeAnalysis = {
      id: myId,
      fen,
      sideToMove,
      linesByMultipv: new Map(),
      maxDepth: 0,
      onUpdate,
    };

    onUpdate({
      fen,
      depth: 0,
      lines: [],
      isSearching: true,
    });

    this.send('stop');
    await this.waitReady();
    if (this.activeSearchId !== myId) return;

    this.send('setoption name UCI_LimitStrength value false');
    this.send('setoption name Skill Level value 20');
    this.send(`setoption name MultiPV value ${multiPv}`);
    await this.waitReady();
    if (this.activeSearchId !== myId) return;

    this.send(`position fen ${fen}`);
    this.send(`go depth ${targetDepth}`);
  }

  dispose() {
    this.stop();
    if (this.worker) {
      this.send('quit');
      this.worker.terminate();
      this.worker = null;
    }
    this.status = 'idle';
    this.initPromise = null;
  }
}

export const stockfishEngine = new StockfishEngine();
