import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const workflow = fs.readFileSync(".github/workflows/quality-gates.yml", "utf8");
const postgresInit = fs.readFileSync(".github/ci/postgres-init.sql", "utf8");

test("P221 CI runs on pull requests and main branch updates", () => {
  assert.match(workflow, /pull_request:/);
  assert.match(workflow, /push:/);
  assert.match(workflow, /branches: \[main\]/);
});

test("P221 CI uses pinned Node and pnpm toolchain versions", () => {
  assert.match(workflow, /node-version: 22/);
  assert.match(workflow, /version: 10\.0\.0/);
});

test("P221 CI validates backend, storefront, superadmin, POS and mobile", () => {
  for (const required of [
    "pnpm api:typecheck",
    "pnpm --dir backend/api build",
    "pnpm --dir backend/api test",
    "pnpm storefront:build",
    "pnpm --dir apps/superadmin typecheck",
    "pnpm --dir apps/superadmin build",
    "pnpm pos:build",
    "pnpm mobile:typecheck",
    "pnpm mobile:brand:validate"
  ]) assert.ok(workflow.includes(required), `Missing CI step: ${required}`);
});

test("P221 provider database tests use isolated databases and explicit test URLs", () => {
  assert.match(workflow, /P213_DATABASE_URL: postgres:\/\/app_ci:.*@127\.0\.0\.1:5432\/p213_ci/);
  assert.match(workflow, /P218_DATABASE_URL: postgres:\/\/app_ci:.*@127\.0\.0\.1:5432\/p218_ci/);
  assert.match(workflow, /p213-provider-governance-postgres\.test\.mjs/);
  assert.match(workflow, /p218-provider-emergency-concurrency\.integration\.test\.mjs/);
});

test("P221 PostgreSQL CI role cannot bypass RLS or create privileged roles", () => {
  assert.match(postgresInit, /NOSUPERUSER/);
  assert.match(postgresInit, /NOBYPASSRLS/);
  assert.match(postgresInit, /NOCREATEDB/);
  assert.match(postgresInit, /NOCREATEROLE/);
  assert.match(postgresInit, /CREATE DATABASE p213_ci OWNER app_ci/);
  assert.match(postgresInit, /CREATE DATABASE p218_ci OWNER app_ci/);
});

test("P221 CI has read-only repository permissions and no production deployment step", () => {
  assert.match(workflow, /permissions:\s+contents: read/);
  assert.doesNotMatch(workflow, /production[_ -]?enable|deploy-production|PRODUCTION_DATABASE_URL/i);
});
