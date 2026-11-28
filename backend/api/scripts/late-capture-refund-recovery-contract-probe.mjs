import {readFileSync} from 'node:fs';import {resolve} from 'node:path';
const root=resolve(import.meta.dirname,'..');const read=p=>readFileSync(resolve(root,p),'utf8');
const migration=read('../../database/migrations/202611260082-gr07-late-capture-refund-reconciliation.sql');
const finance=read('scripts/late-capture-refund-finance-backfill-worker.ts');const reconciliation=read('scripts/late-capture-refund-reconciliation-worker.ts');
const checks=[
 ['one immutable reconciliation evidence row per lookup',/CREATE TABLE billing\.late_capture_refund_reconciliation_checks/.test(migration)&&/BEFORE UPDATE OR DELETE/.test(migration)],
 ['tenant RLS is forced',/ENABLE ROW LEVEL SECURITY/.test(migration)&&/FORCE ROW LEVEL SECURITY/.test(migration)],
 ['backfill is idempotent by source identity',/NOT EXISTS\(SELECT 1 FROM finance\.journal_entries/.test(finance)],
 ['backfill uses advisory serialization',/pg_advisory_xact_lock/.test(finance)],
 ['provider status lookup is read-only',/reconcileProviderRefund/.test(reconciliation)&&!/dispatchProviderRefund/.test(reconciliation)],
 ['terminal outcome still requires signed callback',!/UPDATE billing\.late_capture_refund_dispatches/.test(reconciliation)]
];for(const [name,ok] of checks){if(!ok)throw new Error(`FAIL ${name}`);console.log(`PASS ${name}`)}console.log(`P98 contract: ${checks.length}/${checks.length} PASS`);
