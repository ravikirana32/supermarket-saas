BEGIN;
CREATE FUNCTION finance.guard_gst_return_adjustment_semantics_p481() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF (NEW.adjustment_type='customer_credit_note' AND (NEW.tax_side<>'output' OR NEW.direction<>'decrease')) OR
    (NEW.adjustment_type='customer_debit_note' AND (NEW.tax_side<>'output' OR NEW.direction<>'increase')) OR
    (NEW.adjustment_type='supplier_credit_note' AND (NEW.tax_side<>'input' OR NEW.direction<>'decrease')) OR
    (NEW.adjustment_type='supplier_debit_note' AND (NEW.tax_side<>'input' OR NEW.direction<>'increase'))
 THEN RAISE EXCEPTION 'GST_RETURN_ADJUSTMENT_DIRECTION_INVALID'; END IF;
 IF NEW.adjustment_type='prior_period_correction' AND (NEW.original_return_period IS NULL OR NEW.original_return_period>=NEW.return_period)
 THEN RAISE EXCEPTION 'GST_RETURN_ADJUSTMENT_ORIGINAL_PERIOD_INVALID'; END IF;
 IF NEW.original_return_period IS NOT NULL AND NEW.original_return_period>=NEW.return_period
 THEN RAISE EXCEPTION 'GST_RETURN_ADJUSTMENT_ORIGINAL_PERIOD_MUST_PRECEDE_RETURN_PERIOD'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER gst_return_adjustment_semantics_guard BEFORE INSERT OR UPDATE ON finance.gst_return_adjustments FOR EACH ROW EXECUTE FUNCTION finance.guard_gst_return_adjustment_semantics_p481();
COMMIT;
