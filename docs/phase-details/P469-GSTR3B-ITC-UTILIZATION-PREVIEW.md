# P469 — GSTR-3B ITC utilization preview

Date: 2026-12-04  
Status: Source delivered; runtime validation pending  
Section: F  
Gap: GAP-203 (remains PARTIAL)

## Delivered
- Added a preliminary GSTR-3B ITC utilization preview using user-supplied opening electronic credit ledger balances, with a required GST portal evidence reference.
- Current-period input credits include only approved supplier invoices with independent ITC-eligible review; amounts are converted using the invoice FX snapshot. Approved input-tax reversal requests are subtracted. Settlement-fee ITC and RCM ITC are not included in the available credit pool.
- Added explicit `taxSide` to GST return adjustments. Customer credit/debit notes affect output tax; supplier credit/debit notes affect input tax. Prior-period, advance and other adjustments require finance to select the side.
- Applies the GST portal utilization sequence: IGST credit first against IGST liability, then CGST/SGST in a separately configurable permitted order; CGST credit against CGST and SGST credit against SGST before either is used against IGST, with that order separately configurable too; cess credit against cess only. No CGST-to-SGST or SGST-to-CGST cross-utilization is performed. Both directions of permitted cross-utilization have separately configurable order.
- Reverse-charge liabilities are reported as cash-only. RCM ITC is shown separately and excluded until payment and eligibility evidence are independently verified.
- Returns remaining liabilities, cash requirement before cash-ledger balance, unused credit, source counts and set-off allocations. Store Admin exposes the preview.
- Official reference basis: GST Portal GSTR-3B guide, CBIC CGST Act Section 49A and GST Portal's January 2026 utilization advisory.

## Official reference basis
- CBIC CGST Act, Section 49A: https://taxinformation.cbic.gov.in/content-page/explore-act/1000321/1000001
- GST Portal GSTR-3B guide, including payment/set-off priority, cash-only reverse-charge liabilities and utilization options: https://tutorial.gst.gov.in/userguide/returns/Create_and_Submit_GSTR3B.htm
- GSTN advisory on January 2026 GSTR-3B cross-utilization enhancement: https://tutorial.gst.gov.in/downloads/news/advisory_on_interest_calculator.pdf

## Validation
- Contract test authored: `backend/api/scripts/p469-gst-itc-utilization-contract.test.mjs`.
- Test execution, TypeScript/build, migration/rollback, PostgreSQL/RLS, FX and accounting fixtures, API and browser acceptance were not run; owner-deferred.

## Gap/status
GAP-203 remains PARTIAL. The preview depends on user-supplied opening ledger balances; excludes RCM ITC pending verified payment evidence, settlement-fee/import credits, section 9(5) e-commerce liabilities, interest, late fee, negative liability statement balances, cash-ledger balances, refunds and other statutory adjustments; and does not perform GSTN authentication or filing. It is not a GSTN-validated return. No gap-count/status promotion.

## Next
P470 — reconcile RCM ITC with independently verified tax-payment evidence and complete the remaining return readiness controls without claiming GSTN filing absent authorized provider access.
