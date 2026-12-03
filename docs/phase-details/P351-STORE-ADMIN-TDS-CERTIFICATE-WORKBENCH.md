# P351 — Complete Store Admin supplier finance controls

- Repaired the supplier invoice list JSX boundary introduced during the P349 UI insertion.
- Added the supplier TDS certificate workbench: create pending evidence records, list certificate status, and trigger independent verification with a required note.
- Added certificate loading to the Accounting workspace while preserving the payment approval queue and effective-dated TDS rule UI.
- Browser/build/typecheck validation remains owner-deferred; do not treat this source change as runtime-certified.
