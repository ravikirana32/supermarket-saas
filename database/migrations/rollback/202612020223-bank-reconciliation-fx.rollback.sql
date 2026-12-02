BEGIN;
DROP TABLE IF EXISTS finance.bank_reconciliation_matches;DROP TABLE IF EXISTS finance.bank_statement_lines;DROP TABLE IF EXISTS finance.bank_statement_imports;DROP TABLE IF EXISTS finance.exchange_rates;
ALTER TABLE finance.supplier_payments DROP CONSTRAINT IF EXISTS finance_supplier_payment_fx_amounts_check,DROP CONSTRAINT IF EXISTS finance_supplier_payment_fx_fk,
 DROP COLUMN IF EXISTS realized_fx_minor,DROP COLUMN IF EXISTS carrying_ap_minor,DROP COLUMN IF EXISTS exchange_rate_id,DROP COLUMN IF EXISTS exchange_rate,DROP COLUMN IF EXISTS functional_amount_minor;
ALTER TABLE finance.supplier_invoices DROP CONSTRAINT IF EXISTS finance_supplier_invoice_exchange_rate_fk,DROP CONSTRAINT IF EXISTS finance_supplier_invoice_functional_total_check,
 DROP COLUMN IF EXISTS functional_total_minor,DROP COLUMN IF EXISTS functional_input_tax_minor,DROP COLUMN IF EXISTS functional_subtotal_minor,DROP COLUMN IF EXISTS exchange_rate_id,
 DROP COLUMN IF EXISTS exchange_rate,DROP COLUMN IF EXISTS functional_currency_code;
COMMIT;
