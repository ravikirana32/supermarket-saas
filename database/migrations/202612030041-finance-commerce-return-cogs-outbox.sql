BEGIN;
ALTER TABLE finance.posting_outbox DROP CONSTRAINT posting_outbox_source_type_check;
ALTER TABLE finance.posting_outbox ADD CONSTRAINT posting_outbox_source_type_check
 CHECK(source_type IN ('pos_bill','commerce_order','pos_refund','commerce_refund','commerce_return_cogs'));
COMMIT;
