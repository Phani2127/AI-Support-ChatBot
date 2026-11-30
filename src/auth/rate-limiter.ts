import type { NextFunction, Request, RequestHandler, Response } from "express";

/**
 * Small in-memory sliding-window limiter. State is per process: run behind a shared
 * store (e.g. Redis) if the API is scaled horizontally.
 */
export class RateLimiter {
  private hits = new Map<string, number[]>();

  constructor(
    private readonly max: number,
    private readonly windowMs: number,
  ) {
    setInterval(() => this.sweep(), Math.max(windowMs, 60_000)).unref();
  }

  /** Records an attempt; returns false when the key is over its limit. */
  tryConsume(key: string, now = Date.now()): boolean {
    const recent = (this.hits.get(key) ?? []).filter(
      (t) => now - t < this.windowMs,
    );
    if (recent.length >= this.max) {
      this.hits.set(key, recent);
      return false;
    }
    recent.push(now);
    this.hits.set(key, recent);
    return true;
  }

  /** True when the key is at its limit. Does not record an attempt. */
  isFull(key: string, now = Date.now()): boolean {
    const recent = (this.hits.get(key) ?? []).filter(
      (t) => now - t < this.windowMs,
    );
    return recent.length >= this.max;
  }

  reset(): void {
    this.hits.clear();
  }

  private sweep(): void {
    const now = Date.now();
    for (const [key, times] of this.hits) {
      if (times.every((t) => now - t >= this.windowMs)) this.hits.delete(key);
    }
  }
}

/** Express middleware limiting by client IP. */
export function rateLimitByIp(limiter: RateLimiter): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    if (limiter.tryConsume(req.ip ?? "unknown")) return next();
    res.status(429).json({
      success: false,
      message: "Too many requests. Please try again later.",
    });
  };
}
