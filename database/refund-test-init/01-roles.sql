-- Isolated P81 integration database roles. The migration connection uses postgres;
-- application integration tests must connect as this non-superuser role.
CREATE ROLE supermarket_app LOGIN PASSWORD 'p81_local_app_only' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS;
GRANT CONNECT ON DATABASE supermarket_refund_test TO supermarket_app;
