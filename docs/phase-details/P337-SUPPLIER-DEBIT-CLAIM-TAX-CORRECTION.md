# P337 — Supplier debit claim tax mutability correction

P337 corrects the P336 cumulative GST allocation variable so the claim service can assign the calculated cumulative tax delta before persisting the immutable claim line. Adds a focused arithmetic contract proving split claims sum to the original invoice tax.
