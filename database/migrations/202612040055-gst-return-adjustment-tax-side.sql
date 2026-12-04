BEGIN;
ALTER TABLE finance.gst_return_adjustments
 ADD COLUMN tax_side VARCHAR(8) NOT NULL DEFAULT 'output' CHECK(tax_side IN ('output','input'));
UPDATE finance.gst_return_adjustments SET tax_side='input'
 WHERE adjustment_type IN ('supplier_credit_note','supplier_debit_note');
ALTER TABLE finance.gst_return_adjustments
 ADD CONSTRAINT gst_return_adjustment_tax_side_matches_type CHECK(
  (adjustment_type IN ('customer_credit_note','customer_debit_note') AND tax_side='output')
  OR (adjustment_type IN ('supplier_credit_note','supplier_debit_note') AND tax_side='input')
  OR adjustment_type IN ('prior_period_correction','advance_adjustment','other')
 );
COMMIT;
