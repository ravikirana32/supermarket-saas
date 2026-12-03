# P307 — Customer Delivery Tax Summary and Accounting Trace

## Source implementation
- Added an authenticated customer order-detail tax summary with merchandise lines, merchandise GST, delivery taxable value, delivery CGST/SGST/IGST/cess, total delivery GST, discount and order total.
- Added a print-friendly summary view. It is explicitly labelled an order tax summary and does not claim to replace a legally issued GST tax invoice.
- Verified source trace: checkout snapshots delivery taxable value and GST components onto the order; customer order detail returns the recorded values; finance posting separates delivery service revenue (account 4010) and posts the delivery GST components to output tax liabilities.

## Gap status
- GAP-199 RESOLVED at source level: delivery fee is a separately calculated taxable service component, its GST treatment is persisted and returned, and finance journal posting separates delivery revenue and GST. Customer-facing tax summary now exposes the component breakdown.
- GST legal review, tax-code master configuration, invoice statutory compliance and local/runtime acceptance remain deferred; source completion is not tax/legal certification.
