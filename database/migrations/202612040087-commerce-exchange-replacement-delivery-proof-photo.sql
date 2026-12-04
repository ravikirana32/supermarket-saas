BEGIN;
ALTER TABLE commerce.order_exchange_replacement_delivery_proofs
 ADD COLUMN photo_mime VARCHAR(24),ADD COLUMN photo_bytes BYTEA,ADD COLUMN photo_sha256 CHAR(64),
 ADD CONSTRAINT order_exchange_replacement_delivery_proof_photo_check CHECK(
  (photo_mime IS NULL AND photo_bytes IS NULL AND photo_sha256 IS NULL)
  OR (photo_mime IN ('image/jpeg','image/png') AND photo_bytes IS NOT NULL AND octet_length(photo_bytes) BETWEEN 1 AND 614400 AND photo_sha256 IS NOT NULL)
 );
COMMIT;