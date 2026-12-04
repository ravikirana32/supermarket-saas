BEGIN;
DROP TABLE IF EXISTS cash.movement_gl_matches;
DROP FUNCTION IF EXISTS cash.reject_movement_gl_match_mutation();
COMMIT;
