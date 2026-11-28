const RETRYABLE_SQLSTATES = new Set(['40001', '40P01', '55P03']);

export function isRetryableOnCallWorkerError(error) {
  const code = typeof error?.code === 'string' ? error.code : '';
  return RETRYABLE_SQLSTATES.has(code) || code.startsWith('08') || code === '57P01';
}

/**
 * Run one tenant's complete worker batch atomically. Every retry uses a fresh
 * connection and transaction, so a failed attempt cannot leak partial writes.
 */
export async function withTenantWorkerTransaction(pool, tenantId, work, options = {}) {
  if (!tenantId) throw new Error('tenantId is required');
  const maxAttempts = Math.max(1, Math.min(5, Number(options.maxAttempts ?? 3)));
  const baseDelayMs = Math.max(0, Math.min(2000, Number(options.baseDelayMs ?? 100)));
  let lastError;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    let client;
    try {
      client = await pool.connect();
      await client.query('BEGIN');
      await client.query("SET LOCAL lock_timeout = '5s'");
      await client.query("SET LOCAL statement_timeout = '45s'");
      await client.query("SET LOCAL idle_in_transaction_session_timeout = '60s'");
      const result = await work(client, { attempt, maxAttempts });
      await client.query('COMMIT');
      return result;
    } catch (error) {
      lastError = error;
      if (client) { try { await client.query('ROLLBACK'); } catch { /* connection may already be gone */ } }
      await options.onAttemptFailure?.(error, attempt);
      const retryable = isRetryableOnCallWorkerError(error);
      if (retryable) await options.telemetry?.retry?.({ attempt, maxAttempts, error, tenantId });
      if (!retryable || attempt >= maxAttempts) throw error;
    } finally {
      client?.release();
    }
    await new Promise(resolve => setTimeout(resolve, baseDelayMs * attempt));
  }
  throw lastError;
}
