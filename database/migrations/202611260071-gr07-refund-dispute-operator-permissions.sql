BEGIN;
-- GR-07 permissions introduced after the original tenant-owner bootstrap were
-- registered in identity.permissions but were not consistently assigned to
-- tenant-owner. This migration makes the existing operator APIs usable while
-- keeping the API's per-permission and recent-MFA checks authoritative.
INSERT INTO identity.role_permissions(role_id,permission_id)
SELECT r.id,p.id
FROM identity.roles r
CROSS JOIN identity.permissions p
WHERE r.code='tenant-owner'
  AND p.code IN (
    'billing.refund.retry',
    'billing.refund.dispute.manage',
    'billing.refund.dispute.sync',
    'billing.refund.dispute.evidence',
    'billing.refund.dispute.evidence.upload',
    'billing.refund.dispute.deadline.read',
    'billing.refund.dispute.deadline.acknowledge',
    'billing.refund.dispute.evidence.submit',
    'billing.refund.dispute.evidence.submission.read',
    'billing.refund.dispute.evidence.submission.reconcile'
  )
ON CONFLICT(role_id,permission_id) DO NOTHING;
COMMIT;
