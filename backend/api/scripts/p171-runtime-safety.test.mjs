import test from "node:test";
import assert from "node:assert/strict";
import { inspectApiOrigin, inspectDatabaseTarget } from "./p171-runtime-safety.mjs";

test("accepts disposable local PostgreSQL targets", () => {
  assert.equal(inspectDatabaseTarget("postgresql://u:p@localhost:5432/store_test").ok, true);
  assert.equal(inspectDatabaseTarget("postgres://u:p@postgres:5432/store_integration").ok, true);
});
test("rejects missing, non-test, production and remote database targets", () => {
  for (const value of ["", "postgres://u:p@localhost:5432/store", "postgres://u:p@localhost:5432/store_production", "postgres://u:p@remote.example.com:5432/store_test"]) {
    assert.equal(inspectDatabaseTarget(value).ok, false);
  }
});
test("accepts local and test API origins only", () => {
  assert.equal(inspectApiOrigin("http://localhost:8080").ok, true);
  assert.equal(inspectApiOrigin("http://api.test:8080").ok, true);
  assert.equal(inspectApiOrigin("https://api.example.com").ok, false);
  assert.equal(inspectApiOrigin("https://api-production.test").ok, false);
});
test("rejects API origins containing credentials, paths, query or fragment", () => {
  for (const value of ["http://u:p@localhost:8080", "http://localhost:8080/api", "http://localhost:8080?token=x", "http://localhost:8080#frag"]) {
    assert.equal(inspectApiOrigin(value).ok, false);
  }
});
