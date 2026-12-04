BEGIN;
DROP TABLE IF EXISTS delivery.driver_shift_exception_events;
DROP TABLE IF EXISTS delivery.driver_shift_exceptions;
DROP FUNCTION IF EXISTS delivery.reject_driver_shift_exception_event_mutation();
COMMIT;
