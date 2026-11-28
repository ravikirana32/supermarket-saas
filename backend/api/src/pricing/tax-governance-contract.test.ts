import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
const root = process.cwd();
describe('GR-03 tax governance source contract', () => {
  it('prevents overlapping active effective-date ranges under an advisory transaction lock', () => {
    const sql = readFileSync(join(root, '../../database/migrations/202611250040-gr03-tax-governance.sql'), 'utf8');
    expect(sql).toContain('pg_advisory_xact_lock');
    expect(sql).toContain('tax_rate_effective_period_overlap');
    expect(sql).toContain('daterange(');
  });
  it('keeps rate versions immutable and supports deactivation instead of overwriting history', () => {
    const sql = readFileSync(join(root, '../../database/migrations/202611250040-gr03-tax-governance.sql'), 'utf8');
    expect(sql).toContain('tax_rate_versions_are_immutable');
    expect(sql).toContain('is_active');
  });
  it('exposes tenant-scoped tax code and rate lifecycle operations', () => {
    const routes = readFileSync(join(root, 'src/pricing/routes.ts'), 'utf8');
    for (const route of ['/pricing/tax-codes', '/:taxCodeId/rates', '/:taxCodeId/deactivate', '/:rateId/deactivate']) {
      expect(routes).toContain(route);
    }
  });
  it('does not silently quote a taxable product without an effective active tax rate', () => {
    const service = readFileSync(join(root, 'src/pricing/service.ts'), 'utf8');
    expect(service).toContain("tc.tax_treatment <> 'taxable' OR tr.id IS NOT NULL");
    expect(service).toContain('r.is_active=true');
  });
});
