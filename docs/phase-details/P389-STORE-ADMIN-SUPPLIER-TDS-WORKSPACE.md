# P389 — Store Admin supplier TDS policy and register workspace

## Delivered
- Updated the Store Admin TDS rule JSON workbench defaults to include \`panPolicy\` and \`rateWithoutPanBasisPoints\`.
- Added help text for optional, require-finance-accepted-PAN and apply-no-PAN-rate policies, clarifying that finance acceptance is not government issuer verification.
- Added from/to date controls and a download action for the supplier TDS withholding CSV endpoint.
- The download action uses the authenticated tenant context, relies on the endpoint's finance permission/recent-MFA controls, and displays the returned SHA-256 digest.

## Boundaries
- No official eTDS/FVU filing or government PAN verification is claimed. GAP-204 remains PARTIAL.
- Local browser, TypeScript/build and end-to-end finance acceptance remain owner-deferred.

## Acceptance
- Added focused P389 Store Admin source contract tests; authored but not executed here.
