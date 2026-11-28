const FIELDS = Object.freeze(['findingId','startedAt','lastEventAt','recoveredAt','verifiedAt','exhaustedAt','reopenedAt','eventCount','outcome']);
const dateValue = value => value == null ? null : new Date(value).toISOString();
const normalize = value => ({
  findingId: value?.findingId == null ? null : String(value.findingId),
  startedAt: dateValue(value?.startedAt),
  lastEventAt: dateValue(value?.lastEventAt),
  recoveredAt: dateValue(value?.recoveredAt),
  verifiedAt: dateValue(value?.verifiedAt),
  exhaustedAt: dateValue(value?.exhaustedAt),
  reopenedAt: dateValue(value?.reopenedAt),
  eventCount: value?.eventCount == null ? null : Number(value.eventCount),
  outcome: value?.outcome == null ? null : String(value.outcome)
});
export function compareRecoveryProgressCycleProjection(expected, actual) {
  if (!expected || typeof expected !== 'object') throw new Error('INVALID_EXPECTED_CYCLE_PROJECTION');
  if (actual != null && typeof actual !== 'object') throw new Error('INVALID_ACTUAL_CYCLE_PROJECTION');
  const want = normalize(expected);
  const have = actual == null ? null : normalize(actual);
  const differences = {};
  for (const field of FIELDS) {
    if (!have || want[field] !== have[field]) differences[field] = { expected: want[field], actual: have?.[field] ?? null };
  }
  return { drift: Object.keys(differences).length > 0, missing: actual == null, differences, expected: want, actual: have };
}
export function classifyRecoveryProgressCycleIntegrity({ projection, sourceEventCount, identityCollision = false }) {
  if (!Number.isInteger(sourceEventCount) || sourceEventCount < 0) throw new Error('INVALID_SOURCE_EVENT_COUNT');
  if (identityCollision) return 'identity_collision';
  if ((projection == null || projection.missing) && sourceEventCount > 0) return 'missing_projection';
  if (projection && sourceEventCount === 0) return 'orphan_projection';
  if (projection?.drift) return 'projection_drift';
  return 'consistent';
}
export function summarizeRecoveryProgressCycleReconciliation(items) {
  if (!Array.isArray(items)) throw new Error('INVALID_RECONCILIATION_ITEMS');
  const summary = { checked: items.length, consistent: 0, missing: 0, drifted: 0, orphaned: 0, identityCollisions: 0 };
  for (const item of items) {
    switch (item.status) {
      case 'consistent': summary.consistent++; break;
      case 'missing_projection': summary.missing++; break;
      case 'projection_drift': summary.drifted++; break;
      case 'orphan_projection': summary.orphaned++; break;
      case 'identity_collision': summary.identityCollisions++; break;
      default: throw new Error('INVALID_RECONCILIATION_STATUS');
    }
  }
  return summary;
}
