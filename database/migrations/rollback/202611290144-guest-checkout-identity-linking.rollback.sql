-- Forward-safe rollback: retain tenant RLS and nullable fallback consent semantics.
BEGIN;
ALTER TABLE commerce.guest_checkout_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.guest_checkout_sessions FORCE ROW LEVEL SECURITY;
ALTER TABLE commerce.guest_checkout_challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.guest_checkout_challenges FORCE ROW LEVEL SECURITY;
COMMIT;
