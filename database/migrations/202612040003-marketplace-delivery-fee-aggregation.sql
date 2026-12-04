BEGIN;
ALTER TABLE marketplace.parent_order_saga_context
 ADD COLUMN delivery_fee_summary JSONB NOT NULL DEFAULT '{"quoteSource":"not_applicable","currencyCode":null,"storeCount":0,"stores":[],"totals":{"deliveryFeeMinor":"0","deliveryTaxMinor":"0","totalMinor":"0","deliveryCgstMinor":"0","deliverySgstMinor":"0","deliveryIgstMinor":"0","deliveryCessMinor":"0"}}'::jsonb
 CHECK(jsonb_typeof(delivery_fee_summary)='object');
COMMIT;
