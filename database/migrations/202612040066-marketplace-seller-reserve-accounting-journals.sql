BEGIN;
INSERT INTO platform.ledger_accounts(account_code,account_name,account_type,normal_balance,is_control_account) VALUES
 ('1020-MARKETPLACE-SELLER-CASH-CLEARING','Marketplace seller funds clearing','asset','D',true),
 ('2100-SELLER-PAYOUT-PAYABLE','Marketplace seller payout payable','liability','C',true),
 ('2110-SELLER-RESERVE-PAYABLE','Marketplace seller reserve payable','liability','C',true),
 ('1210-SELLER-DISPUTE-RECOVERY-RECEIVABLE','Marketplace seller dispute recovery receivable','asset','D',true)
ON CONFLICT(account_code) DO NOTHING;

CREATE TABLE marketplace.seller_reserve_journal_exceptions(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,reserve_id UUID NOT NULL,
 release_request_id UUID,
 exception_code VARCHAR(64) NOT NULL,detail VARCHAR(500) NOT NULL,created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(reserve_id) REFERENCES marketplace.parent_payment_seller_reserves(id) ON DELETE RESTRICT,
 FOREIGN KEY(release_request_id) REFERENCES marketplace.parent_payment_seller_reserve_releases(id) ON DELETE RESTRICT
);
CREATE INDEX seller_reserve_journal_exceptions_idx ON marketplace.seller_reserve_journal_exceptions(tenant_id,created_at DESC);
ALTER TABLE marketplace.seller_reserve_journal_exceptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE marketplace.seller_reserve_journal_exceptions FORCE ROW LEVEL SECURITY;
CREATE POLICY seller_reserve_journal_exceptions_platform_read ON marketplace.seller_reserve_journal_exceptions FOR SELECT
 USING(EXISTS(SELECT 1 FROM platform.platform_roles pr JOIN identity.roles r ON r.id=pr.role_id
  JOIN identity.role_permissions rp ON rp.role_id=r.id JOIN identity.permissions p ON p.id=rp.permission_id
  WHERE pr.user_id=NULLIF(current_setting('app.user_id',true),'')::uuid AND p.code='platform.marketplace.route.read'));
CREATE FUNCTION marketplace.reject_seller_reserve_journal_exception_mutation_p484() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'SELLER_RESERVE_JOURNAL_EXCEPTIONS_APPEND_ONLY'; END $$;
CREATE TRIGGER seller_reserve_journal_exceptions_append_only BEFORE UPDATE OR DELETE ON marketplace.seller_reserve_journal_exceptions FOR EACH ROW EXECUTE FUNCTION marketplace.reject_seller_reserve_journal_exception_mutation_p484();

-- Historical reserve accruals are backfilled only where the immutable commission allocation reconciles exactly.
INSERT INTO platform.ledger_journals(source_type,source_id,tenant_id,currency_code,memo,created_by)
SELECT 'marketplace_seller_payout_accrual',r.id,r.tenant_id,r.currency_code,'Marketplace seller payout entitlement accrual',NULL
FROM marketplace.parent_payment_seller_reserves r
JOIN marketplace.platform_commission_entries ce ON ce.attempt_id=r.attempt_id AND ce.parent_child_id=r.parent_child_id
WHERE r.status IN ('held','released')
 AND ce.settlement_gross_amount_minor=ce.commission_settlement_amount_minor+ce.recovery_offset_minor+ce.reserve_amount_minor+ce.seller_transfer_amount_minor
ON CONFLICT(source_type,source_id) DO NOTHING;
INSERT INTO platform.ledger_journal_lines(journal_id,line_number,account_code,debit_minor,credit_minor)
SELECT j.id,1,'1020-MARKETPLACE-SELLER-CASH-CLEARING',ce.reserve_amount_minor+ce.seller_transfer_amount_minor,0
FROM platform.ledger_journals j
JOIN marketplace.parent_payment_seller_reserves r ON r.id=j.source_id
JOIN marketplace.platform_commission_entries ce ON ce.attempt_id=r.attempt_id AND ce.parent_child_id=r.parent_child_id
WHERE j.source_type='marketplace_seller_payout_accrual' AND NOT EXISTS(SELECT 1 FROM platform.ledger_journal_lines l WHERE l.journal_id=j.id);
INSERT INTO platform.ledger_journal_lines(journal_id,line_number,account_code,debit_minor,credit_minor)
SELECT j.id,2,'2100-SELLER-PAYOUT-PAYABLE',0,ce.reserve_amount_minor+ce.seller_transfer_amount_minor
FROM platform.ledger_journals j
JOIN marketplace.parent_payment_seller_reserves r ON r.id=j.source_id
JOIN marketplace.platform_commission_entries ce ON ce.attempt_id=r.attempt_id AND ce.parent_child_id=r.parent_child_id
WHERE j.source_type='marketplace_seller_payout_accrual' AND NOT EXISTS(SELECT 1 FROM platform.ledger_journal_lines l WHERE l.journal_id=j.id AND l.line_number=2);

-- Reclass the held portion from ordinary seller payable to the dedicated reserve liability.
INSERT INTO platform.ledger_journals(source_type,source_id,tenant_id,currency_code,memo,created_by)
SELECT 'marketplace_seller_reserve_hold',r.id,r.tenant_id,r.currency_code,'Marketplace seller reserve liability reclassification',NULL
FROM marketplace.parent_payment_seller_reserves r
JOIN marketplace.platform_commission_entries ce ON ce.attempt_id=r.attempt_id AND ce.parent_child_id=r.parent_child_id
WHERE r.status IN ('held','released') AND ce.reserve_amount_minor=r.reserve_amount_minor
ON CONFLICT(source_type,source_id) DO NOTHING;
INSERT INTO platform.ledger_journal_lines(journal_id,line_number,account_code,debit_minor,credit_minor)
SELECT j.id,1,'2100-SELLER-PAYOUT-PAYABLE',r.reserve_amount_minor,0
FROM platform.ledger_journals j JOIN marketplace.parent_payment_seller_reserves r ON r.id=j.source_id
WHERE j.source_type='marketplace_seller_reserve_hold' AND NOT EXISTS(SELECT 1 FROM platform.ledger_journal_lines l WHERE l.journal_id=j.id);
INSERT INTO platform.ledger_journal_lines(journal_id,line_number,account_code,debit_minor,credit_minor)
SELECT j.id,2,'2110-SELLER-RESERVE-PAYABLE',0,r.reserve_amount_minor
FROM platform.ledger_journals j JOIN marketplace.parent_payment_seller_reserves r ON r.id=j.source_id
WHERE j.source_type='marketplace_seller_reserve_hold' AND NOT EXISTS(SELECT 1 FROM platform.ledger_journal_lines l WHERE l.journal_id=j.id AND l.line_number=2);

-- Confirmed historical releases settle reserve liability through cash transfer and/or receivable netting.
INSERT INTO platform.ledger_journals(source_type,source_id,tenant_id,currency_code,memo,created_by)
SELECT 'marketplace_seller_reserve_release',x.id,x.tenant_id,x.currency_code,'Marketplace seller reserve release settlement',NULL
FROM marketplace.parent_payment_seller_reserve_releases x
WHERE x.status='confirmed' AND x.reserve_amount_minor=x.amount_minor+x.recovery_offset_minor
 AND EXISTS(SELECT 1 FROM platform.ledger_journals h WHERE h.source_type='marketplace_seller_reserve_hold' AND h.source_id=x.reserve_id)
ON CONFLICT(source_type,source_id) DO NOTHING;
INSERT INTO platform.ledger_journal_lines(journal_id,line_number,account_code,debit_minor,credit_minor)
SELECT j.id,1,'2110-SELLER-RESERVE-PAYABLE',x.reserve_amount_minor,0
FROM platform.ledger_journals j JOIN marketplace.parent_payment_seller_reserve_releases x ON x.id=j.source_id
WHERE j.source_type='marketplace_seller_reserve_release' AND NOT EXISTS(SELECT 1 FROM platform.ledger_journal_lines l WHERE l.journal_id=j.id);
INSERT INTO platform.ledger_journal_lines(journal_id,line_number,account_code,debit_minor,credit_minor)
SELECT j.id,2,'1010-PAYMENT-CLEARING',0,x.amount_minor
FROM platform.ledger_journals j JOIN marketplace.parent_payment_seller_reserve_releases x ON x.id=j.source_id
WHERE j.source_type='marketplace_seller_reserve_release' AND x.amount_minor>0 AND NOT EXISTS(SELECT 1 FROM platform.ledger_journal_lines l WHERE l.journal_id=j.id AND l.line_number=2);
INSERT INTO platform.ledger_journal_lines(journal_id,line_number,account_code,debit_minor,credit_minor)
SELECT j.id,CASE WHEN x.amount_minor>0 THEN 3 ELSE 2 END,'1210-SELLER-DISPUTE-RECOVERY-RECEIVABLE',0,x.recovery_offset_minor
FROM platform.ledger_journals j JOIN marketplace.parent_payment_seller_reserve_releases x ON x.id=j.source_id
WHERE j.source_type='marketplace_seller_reserve_release' AND x.recovery_offset_minor>0
 AND NOT EXISTS(SELECT 1 FROM platform.ledger_journal_lines l WHERE l.journal_id=j.id AND l.account_code='1210-SELLER-DISPUTE-RECOVERY-RECEIVABLE');

-- Retain explicit exceptions instead of inventing accounting entries where source allocation does not reconcile.
INSERT INTO marketplace.seller_reserve_journal_exceptions(tenant_id,reserve_id,exception_code,detail)
SELECT r.tenant_id,r.id,
 CASE WHEN ce.id IS NULL THEN 'COMMISSION_SOURCE_MISSING' ELSE 'PAYOUT_ALLOCATION_MISMATCH' END,
 CASE WHEN ce.id IS NULL THEN 'No immutable platform commission allocation exists for this reserve.'
 ELSE 'Commission, recovery offset, reserve and seller transfer amounts do not reconcile to settlement gross.' END
FROM marketplace.parent_payment_seller_reserves r
LEFT JOIN marketplace.platform_commission_entries ce ON ce.attempt_id=r.attempt_id AND ce.parent_child_id=r.parent_child_id
WHERE r.status IN ('held','released') AND (ce.id IS NULL OR ce.settlement_gross_amount_minor<>ce.commission_settlement_amount_minor+ce.recovery_offset_minor+ce.reserve_amount_minor+ce.seller_transfer_amount_minor);
INSERT INTO marketplace.seller_reserve_journal_exceptions(tenant_id,reserve_id,release_request_id,exception_code,detail)
SELECT r.tenant_id,r.id,x.id,'RELEASE_AMOUNT_MISMATCH','Confirmed reserve release transfer plus receivable offset does not equal the released reserve portion.'
FROM marketplace.parent_payment_seller_reserve_releases x JOIN marketplace.parent_payment_seller_reserves r ON r.id=x.reserve_id
WHERE x.status='confirmed' AND x.reserve_amount_minor<>x.amount_minor+x.recovery_offset_minor;
INSERT INTO marketplace.seller_reserve_journal_exceptions(tenant_id,reserve_id,release_request_id,exception_code,detail)
SELECT r.tenant_id,r.id,x.id,'RELEASE_WITHOUT_HOLD_JOURNAL','Confirmed release exists but the corresponding reserve liability reclassification journal is missing.'
FROM marketplace.parent_payment_seller_reserve_releases x JOIN marketplace.parent_payment_seller_reserves r ON r.id=x.reserve_id
WHERE x.status='confirmed' AND NOT EXISTS(SELECT 1 FROM platform.ledger_journals h WHERE h.source_type='marketplace_seller_reserve_hold' AND h.source_id=x.reserve_id);
COMMIT;
