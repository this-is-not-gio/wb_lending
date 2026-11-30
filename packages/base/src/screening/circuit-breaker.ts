/**
 * In-memory circuit breaker (design 12, PRD IH-003). Opens after `threshold` unavailable results in a row and
 * stays open for `openMs`; the first call after that is a trial. One per process, like the simulator modes.
 */
export class CircuitBreaker {
  private failures = 0;
  private openedAt: number | null = null;

  constructor(
    readonly threshold = 5,
    readonly openMs = 60_000,
    private readonly now: () => number = Date.now,
  ) {}

  /** True while open: callers must not contact the service. */
  isOpen(): boolean {
    if (this.openedAt === null) return false;
    if (this.now() - this.openedAt >= this.openMs) {
      // Half-open: allow one trial; a failure re-opens at once (failures is still at the threshold).
      this.openedAt = null;
      return false;
    }
    return true;
  }

  success(): void {
    this.failures = 0;
    this.openedAt = null;
  }

  failure(): void {
    this.failures += 1;
    if (this.failures >= this.threshold) this.openedAt = this.now();
  }

  reset(): void {
    this.success();
  }
}
