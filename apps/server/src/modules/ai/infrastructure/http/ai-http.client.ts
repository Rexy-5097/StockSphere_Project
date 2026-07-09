/**
 * AiHttpClient
 *
 * Typed HTTP client for communication with the FastAPI AI microservice.
 * Implements:
 *  - Configurable timeout
 *  - Exponential-backoff retry (up to 3 attempts)
 *  - Simple in-process circuit breaker (CLOSED / OPEN / HALF_OPEN)
 *  - Full TypeScript typed request/response
 */

type CircuitState = 'CLOSED' | 'OPEN' | 'HALF_OPEN';

interface CircuitBreakerState {
  state: CircuitState;
  failureCount: number;
  lastFailureAt: number;
  halfOpenAttempts: number;
}

export class AiHttpClient {
  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly maxRetries: number;
  private readonly circuitBreaker: CircuitBreakerState;
  private readonly failureThreshold: number = 5;
  private readonly resetTimeoutMs: number = 30_000;

  constructor(params?: { baseUrl?: string; timeoutMs?: number; maxRetries?: number }) {
    this.baseUrl = params?.baseUrl ?? process.env.AI_SERVICE_URL ?? 'http://localhost:8000';
    this.timeoutMs = params?.timeoutMs ?? 10_000;
    this.maxRetries = params?.maxRetries ?? 3;
    this.circuitBreaker = {
      state: 'CLOSED',
      failureCount: 0,
      lastFailureAt: 0,
      halfOpenAttempts: 0,
    };
  }

  // ─── Circuit Breaker Logic ───────────────────────────────────────────────────

  private isCircuitOpen(): boolean {
    const cb = this.circuitBreaker;
    if (cb.state === 'OPEN') {
      const elapsed = Date.now() - cb.lastFailureAt;
      if (elapsed > this.resetTimeoutMs) {
        cb.state = 'HALF_OPEN';
        cb.halfOpenAttempts = 0;
        return false;
      }
      return true;
    }
    return false;
  }

  private onSuccess(): void {
    const cb = this.circuitBreaker;
    cb.failureCount = 0;
    cb.state = 'CLOSED';
    cb.halfOpenAttempts = 0;
  }

  private onFailure(): void {
    const cb = this.circuitBreaker;
    cb.failureCount++;
    cb.lastFailureAt = Date.now();
    if (cb.state === 'HALF_OPEN' || cb.failureCount >= this.failureThreshold) {
      cb.state = 'OPEN';
    }
  }

  // ─── Core HTTP ──────────────────────────────────────────────────────────────

  private async fetchWithTimeout(url: string, options: RequestInit): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      return await fetch(url, { ...options, signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }
  }

  public async post<TReq, TRes>(path: string, body: TReq): Promise<TRes> {
    if (this.isCircuitOpen()) {
      throw new Error(
        `AI service circuit breaker is OPEN. Service at ${this.baseUrl} appears to be down.`
      );
    }

    let lastError: Error = new Error('Unknown error');

    for (let attempt = 1; attempt <= this.maxRetries; attempt++) {
      try {
        const response = await this.fetchWithTimeout(`${this.baseUrl}${path}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });

        if (!response.ok) {
          const text = await response.text().catch(() => '');
          throw new Error(`AI service returned HTTP ${response.status}: ${text}`);
        }

        const data = (await response.json()) as TRes;
        this.onSuccess();
        return data;
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));

        // Do not retry client-side aborts (timeout) on last attempt
        if (attempt < this.maxRetries) {
          await this.sleep(Math.min(100 * Math.pow(2, attempt - 1), 2000));
        }
      }
    }

    this.onFailure();
    throw lastError;
  }

  public async get<TRes>(path: string): Promise<TRes> {
    if (this.isCircuitOpen()) {
      throw new Error(`AI service circuit breaker is OPEN.`);
    }

    try {
      const response = await this.fetchWithTimeout(`${this.baseUrl}${path}`, { method: 'GET' });
      if (!response.ok) {
        const text = await response.text().catch(() => '');
        throw new Error(`AI service returned HTTP ${response.status}: ${text}`);
      }
      const data = (await response.json()) as TRes;
      this.onSuccess();
      return data;
    } catch (error) {
      this.onFailure();
      throw error;
    }
  }

  public getCircuitState(): CircuitState {
    return this.circuitBreaker.state;
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
