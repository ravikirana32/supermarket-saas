-- Disposable CI-only databases. The application test role is deliberately
-- non-superuser and cannot bypass forced row-level security policies.
CREATE ROLE app_ci LOGIN PASSWORD 'app_ci_local_only' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;
CREATE DATABASE p213_ci OWNER app_ci;
CREATE DATABASE p218_ci OWNER app_ci;

CREATE DATABASE p225_ci OWNER app_ci;
