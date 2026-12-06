# Shiprocket Carrier Statement and Settlement Reconciliation

## Purpose
Import Shiprocket account statement pages, match statement lines to the selected store's carrier shipments, review unmatched/ambiguous lines, and post balanced finance journals with maker-checker controls.

## Import
1. Open Store Admin → Delivery → Shiprocket settlement reconciliation.
2. Select the statement date range and provider page. The integration requests up to 100 rows per page.
3. Import the page. The application stores a tenant/store-scoped batch and hashes provider payloads. Re-importing the same page content is idempotent; provider transaction IDs are deduplicated across pages.
4. Review the matched, unmatched, ambiguous and account-level counts. AWB, channel order ID and provider order ID are used to match only shipments belonging to the selected store. The imported statement retains entered, applied, charged, billed and volumetric weights.

## Resolve exceptions
- matched: exactly one local Shiprocket shipment matched.
- unmatched: provider references did not match a local shipment.
- ambiguous: multiple local shipments matched; do not auto-select one.
- account_level: the statement row has no shipment reference.
- For unmatched/ambiguous rows, a finance operator can manually link a local shipment using its UUID, a reason and an evidence reference. The resolver must be different from the statement importer. A mismatch override requires supporting evidence.

## Journal posting
- Journal posting is deliberately manual; the system does not guess expense, wallet, COD or bank accounts from provider descriptions.
- A different operator from the importer must select the debit and credit account codes, enter a journal narration and evidence reference, and pass recent MFA. If a row was manually linked, the poster must also be different from the resolver.
- The application posts a balanced journal through the finance journal service with both journal lines tagged to the selected store, and records the journal ID and audit event in the same tenant transaction.
- The provider statement is denominated in INR. Direct journal posting requires the tenant's functional currency to be INR; other functional currencies require a separately reviewed FX workflow.
- A statement row with zero amount cannot be posted. Resolve the source data or leave it as a non-posting informational line.

## Discrepancy review and production acceptance
- The billing discrepancy endpoint is displayed as a read-only provider summary. Investigate charge-weight differences against the provider panel and shipment package snapshots.
- Verify the actual statement/discrepancy payload shape, date filtering, pagination, duplicate transaction IDs, COD credits, charges and wallet movements in a Shiprocket sandbox or controlled test account before enabling production posting.
- Do not treat a statement import as proof of bank settlement. Reconcile wallet movements and bank deposits against bank statements using the finance bank-reconciliation workflow.
- Never log API credentials, bearer tokens or raw customer details from provider payloads.
