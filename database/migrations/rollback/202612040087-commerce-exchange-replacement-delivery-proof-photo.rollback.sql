BEGIN;
ALTER TABLE commerce.order_exchange_replacement_delivery_proofs
 DROP CONSTRAINT order_exchange_replacement_delivery_proof_photo_check,
 DROP COLUMN photo_sha256,DROP COLUMN photo_bytes,DROP COLUMN photo_mime;
COMMIT;