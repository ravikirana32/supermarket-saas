# P330 — Partial settlement replay correction

P330 corrects partial PSP settlement replay handling. When a provider settlement reference already exists, the allocation-balance check excludes that batch's own prior items while still counting all other batches. The existing-batch identity and exact allocated-amount comparison remains the final replay guard. This allows exact replays of full or partial settlement batches without counting their own allocation twice.
