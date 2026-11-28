/**
 * Graceful lifecycle coordinator for one-shot on-call workers.
 * A shutdown signal prevents the next tenant batch from starting. The current
 * tenant transaction is allowed to finish (or roll back through the shared
 * transaction wrapper) before the caller closes the pool in its finally block.
 */
export function createOnCallWorkerLifecycle(pool, options = {}) {
  if (!pool || typeof pool.end !== 'function') throw new TypeError('A PostgreSQL pool with end() is required');
  const signalTarget = options.signalTarget ?? process;
  const logger = options.logger ?? console;
  const workerName = String(options.workerName ?? 'notification-oncall-worker');
  let shutdownRequested = false;
  let shutdownSignal = null;
  let shutdownAt = null;
  let shutdownPromise = null;
  let closed = false;
  let warningTimer = null;
  const warningAfterMs = Math.max(1_000, Math.min(300_000, Number(options.warningAfterMs ?? 60_000)));

  const onSignal = signal => {
    if (shutdownRequested) {
      logger.warn?.(JSON.stringify({ event: 'worker_shutdown_signal_repeated', worker: workerName, signal }));
      return;
    }
    shutdownRequested = true;
    shutdownSignal = signal;
    shutdownAt = Date.now();
    logger.info?.(JSON.stringify({ event: 'worker_shutdown_requested', worker: workerName, signal, action: 'finish_current_tenant_then_stop_claiming' }));
    warningTimer = setTimeout(() => {
      logger.error?.(JSON.stringify({ event: 'worker_shutdown_slow', worker: workerName, signal, elapsedMs: Date.now() - shutdownAt, action: 'current_batch_still_draining' }));
    }, warningAfterMs);
    warningTimer.unref?.();
  };
  const onSigterm = () => onSignal('SIGTERM');
  const onSigint = () => onSignal('SIGINT');
  signalTarget.on?.('SIGTERM', onSigterm);
  signalTarget.on?.('SIGINT', onSigint);

  return {
    shouldStop() { return shutdownRequested; },
    getStatus() {
      return { shutdownRequested, shutdownSignal, shutdownAt, closed };
    },
    async shutdown() {
      if (shutdownPromise) return shutdownPromise;
      shutdownPromise = (async () => {
        if (warningTimer) clearTimeout(warningTimer);
        signalTarget.off?.('SIGTERM', onSigterm);
        signalTarget.off?.('SIGINT', onSigint);
        if (!closed) {
          await pool.end();
          closed = true;
        }
        const status = { event: 'worker_shutdown_complete', worker: workerName, signal: shutdownSignal, drained: true, elapsedMs: shutdownAt ? Date.now() - shutdownAt : 0 };
        logger.info?.(JSON.stringify(status));
        return status;
      })();
      return shutdownPromise;
    }
  };
}
