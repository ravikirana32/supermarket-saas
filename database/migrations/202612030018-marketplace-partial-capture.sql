BEGIN;
ALTER TABLE marketplace.parent_orders ADD COLUMN captured_total_minor BIGINT NOT NULL DEFAULT 0;
ALTER TABLE marketplace.parent_order_children ADD COLUMN captured_amount_minor BIGINT NOT NULL DEFAULT 0;
ALTER TABLE marketplace.parent_payment_attempts DROP CONSTRAINT IF EXISTS parent_payment_attempts_parent_order_id_key;
ALTER TABLE marketplace.parent_payment_attempts ADD COLUMN attempt_number INTEGER NOT NULL DEFAULT 1;
ALTER TABLE marketplace.parent_payment_attempts ADD COLUMN captured_amount_minor BIGINT NOT NULL DEFAULT 0;
ALTER TABLE marketplace.parent_payment_attempts ADD CONSTRAINT parent_payment_attempts_parent_attempt_number_key UNIQUE(parent_order_id,attempt_number);
UPDATE marketplace.parent_payment_attempts SET captured_amount_minor=amount_minor WHERE status='captured';
UPDATE marketplace.parent_orders p SET captured_total_minor=COALESCE((
 SELECT SUM(a.captured_amount_minor) FROM marketplace.parent_payment_attempts a
 WHERE a.parent_order_id=p.id AND a.user_id=p.user_id AND a.status='captured'),0);
UPDATE marketplace.parent_order_children c SET captured_amount_minor=COALESCE((
 SELECT SUM((allocation->>'gross')::bigint)
 FROM marketplace.parent_payment_attempts a
 CROSS JOIN LATERAL jsonb_array_elements(a.allocation_snapshot) allocation
 WHERE a.parent_order_id=c.parent_order_id AND a.user_id=c.user_id AND a.status='captured'
  AND allocation->>'parentChildId'=c.id::text),0);
ALTER TABLE marketplace.parent_orders ADD CONSTRAINT parent_orders_captured_total_check CHECK(captured_total_minor>=0 AND captured_total_minor<=total_minor);
ALTER TABLE marketplace.parent_order_children ADD CONSTRAINT parent_order_children_captured_amount_check CHECK(captured_amount_minor>=0 AND captured_amount_minor<=settlement_amount_minor);
ALTER TABLE marketplace.parent_payment_attempts ADD CONSTRAINT parent_payment_attempts_captured_amount_check CHECK(captured_amount_minor>=0 AND captured_amount_minor<=amount_minor);
CREATE INDEX marketplace_parent_payment_attempts_recovery_idx ON marketplace.parent_payment_attempts(parent_order_id,status,attempt_number);
CREATE INDEX marketplace_parent_order_children_capture_idx ON marketplace.parent_order_children(parent_order_id,captured_amount_minor,settlement_amount_minor);
COMMIT;
