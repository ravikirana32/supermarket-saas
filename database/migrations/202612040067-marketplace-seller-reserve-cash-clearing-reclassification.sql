BEGIN;
-- Correct historical reserve-release cash classification using a new balanced journal.
-- Original posted journals and lines are immutable and are never updated or deleted.
INSERT INTO platform.ledger_journals(source_type,source_id,tenant_id,currency_code,memo,created_by)
SELECT 'marketplace_seller_reserve_cash_clearing_reclass',x.id,x.tenant_id,x.currency_code,'Reclassify historical marketplace seller reserve release to marketplace seller cash clearing',NULL
FROM marketplace.parent_payment_seller_reserve_releases x
JOIN platform.ledger_journals original_j ON original_j.source_type='marketplace_seller_reserve_release' AND original_j.source_id=x.id AND original_j.tenant_id=x.tenant_id
JOIN platform.ledger_journal_lines original_line ON original_line.journal_id=original_j.id AND original_line.account_code='1010-PAYMENT-CLEARING' AND original_line.credit_minor=x.amount_minor
WHERE x.status='confirmed' AND x.amount_minor>0
 AND NOT EXISTS(SELECT 1 FROM platform.ledger_journals prior WHERE prior.source_type='marketplace_seller_reserve_cash_clearing_reclass' AND prior.source_id=x.id AND prior.tenant_id=x.tenant_id)
ON CONFLICT(source_type,source_id) DO NOTHING;
INSERT INTO platform.ledger_journal_lines(journal_id,line_number,account_code,debit_minor,credit_minor)
SELECT reclass.id,1,'1010-PAYMENT-CLEARING',x.amount_minor,0
FROM platform.ledger_journals reclass JOIN marketplace.parent_payment_seller_reserve_releases x ON x.id=reclass.source_id AND x.tenant_id=reclass.tenant_id
WHERE reclass.source_type='marketplace_seller_reserve_cash_clearing_reclass' AND x.status='confirmed' AND x.amount_minor>0
 AND NOT EXISTS(SELECT 1 FROM platform.ledger_journal_lines l WHERE l.journal_id=reclass.id AND l.line_number=1);
INSERT INTO platform.ledger_journal_lines(journal_id,line_number,account_code,debit_minor,credit_minor)
SELECT reclass.id,2,'1020-MARKETPLACE-SELLER-CASH-CLEARING',0,x.amount_minor
FROM platform.ledger_journals reclass JOIN marketplace.parent_payment_seller_reserve_releases x ON x.id=reclass.source_id AND x.tenant_id=reclass.tenant_id
WHERE reclass.source_type='marketplace_seller_reserve_cash_clearing_reclass' AND x.status='confirmed' AND x.amount_minor>0
 AND NOT EXISTS(SELECT 1 FROM platform.ledger_journal_lines l WHERE l.journal_id=reclass.id AND l.line_number=2);
INSERT INTO marketplace.seller_reserve_journal_exceptions(tenant_id,reserve_id,release_request_id,exception_code,detail)
SELECT r.tenant_id,r.id,x.id,'RELEASE_CASH_CLEARING_MISMATCH','Confirmed reserve release has no exact matching credit to legacy 1010 or dedicated 1020 clearing; manual finance review is required.'
FROM marketplace.parent_payment_seller_reserve_releases x
JOIN marketplace.parent_payment_seller_reserves r ON r.id=x.reserve_id AND r.tenant_id=x.tenant_id
JOIN platform.ledger_journals original_j ON original_j.source_type='marketplace_seller_reserve_release' AND original_j.source_id=x.id AND original_j.tenant_id=x.tenant_id
WHERE x.status='confirmed' AND x.amount_minor>0
 AND NOT EXISTS(SELECT 1 FROM platform.ledger_journal_lines l WHERE l.journal_id=original_j.id AND l.credit_minor=x.amount_minor AND l.account_code IN ('1010-PAYMENT-CLEARING','1020-MARKETPLACE-SELLER-CASH-CLEARING'))
 AND NOT EXISTS(SELECT 1 FROM marketplace.seller_reserve_journal_exceptions e WHERE e.tenant_id=r.tenant_id AND e.reserve_id=r.id AND e.release_request_id=x.id AND e.exception_code='RELEASE_CASH_CLEARING_MISMATCH');
COMMIT;