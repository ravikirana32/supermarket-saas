BEGIN;
ALTER TABLE commerce.order_return_requested_lines
 ADD COLUMN legacy_backfill BOOLEAN NOT NULL DEFAULT false;
-- Preserve the exact inspected scope for completed legacy requests.
INSERT INTO commerce.order_return_requested_lines
 (tenant_id,request_id,order_id,order_line_id,quantity,legacy_backfill)
SELECT r.tenant_id,r.id,r.order_id,rl.order_line_id,SUM(rl.quantity),true
FROM commerce.order_cancellation_requests r
JOIN commerce.order_return_inspection_completions c ON c.tenant_id=r.tenant_id AND c.request_id=r.id
JOIN commerce.order_return_lines rl ON rl.tenant_id=r.tenant_id AND rl.request_id=r.id AND rl.status IN ('restocked','disposed')
WHERE r.request_type='return'
 AND NOT EXISTS(SELECT 1 FROM commerce.order_return_requested_lines s WHERE s.tenant_id=r.tenant_id AND s.request_id=r.id)
GROUP BY r.tenant_id,r.id,r.order_id,rl.order_line_id
ON CONFLICT(tenant_id,request_id,order_line_id) DO NOTHING;
-- For legacy requests without an inspection completion, conservatively reserve the full order scope.
INSERT INTO commerce.order_return_requested_lines
 (tenant_id,request_id,order_id,order_line_id,quantity,legacy_backfill)
SELECT r.tenant_id,r.id,r.order_id,ol.id,ol.quantity,true
FROM commerce.order_cancellation_requests r
JOIN commerce.order_lines ol ON ol.tenant_id=r.tenant_id AND ol.order_id=r.order_id
WHERE r.request_type='return' AND r.status<>'rejected'
 AND NOT EXISTS(SELECT 1 FROM commerce.order_return_requested_lines s WHERE s.tenant_id=r.tenant_id AND s.request_id=r.id)
ON CONFLICT(tenant_id,request_id,order_line_id) DO NOTHING;
CREATE INDEX order_return_requested_lines_legacy_idx
 ON commerce.order_return_requested_lines(tenant_id,order_id,legacy_backfill);
COMMIT;