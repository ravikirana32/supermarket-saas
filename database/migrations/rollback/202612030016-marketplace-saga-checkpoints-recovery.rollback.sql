BEGIN;
DROP POLICY IF EXISTS marketplace_saga_steps_user_isolation ON marketplace.parent_order_saga_steps;
ALTER TABLE marketplace.parent_order_saga_steps DISABLE ROW LEVEL SECURITY;
DROP TABLE IF EXISTS marketplace.parent_order_saga_steps;
DROP POLICY IF EXISTS marketplace_saga_context_user_isolation ON marketplace.parent_order_saga_context;
ALTER TABLE marketplace.parent_order_saga_context DISABLE ROW LEVEL SECURITY;
DROP TABLE IF EXISTS marketplace.parent_order_saga_context;
COMMIT;