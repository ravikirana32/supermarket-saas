BEGIN;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM finance.posting_outbox WHERE source_type='commerce_return_cogs') THEN
  RAISE EXCEPTION 'FINANCE_COMMERCE_RETURN_COGS_OUTBOX_ROWS_EXIST';
 END IF;
END $$;
ALTER TABLE finance.posting_outbox DROP CONSTRAINT posting_outbox_source_type_check;
ALTER TABLE finance.posting_outbox ADD CONSTRAINT posting_outbox_source_type_check
 CHECK(source_type IN ('pos_bill','commerce_order','pos_refund','commerce_refund'));
COMMIT;
