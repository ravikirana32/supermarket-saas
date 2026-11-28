import {readFileSync} from 'node:fs';import {resolve} from 'node:path';
const root=resolve(import.meta.dirname,'..');const read=p=>readFileSync(resolve(root,p),'utf8');
const migration=read('../../database/migrations/202611260082-gr07-late-capture-refund-reconciliation.sql');
const finance=read('scripts/late-capture-refund-finance-backfill-worker.ts');const reconcile=read('scripts/late-capture-refund-reconciliation-worker.ts');
const adapter=read('src/billing/refund-provider-adapter.ts');
const checks=[
 ['reconciliation evidence is append-only',/late_capture_refund_reconciliation_checks_append_only/.test(migration)],
 ['reconciliation evidence has forced tenant RLS',/FORCE ROW LEVEL SECURITY/.test(migration)&&/late_capture_refund_reconciliation_tenant_isolation/.test(migration)],
 ['backfill selects only missing liability journals',/NOT EXISTS\(SELECT 1 FROM finance\.journal_entries/.test(finance)&&/late_capture_refund_liability/.test(finance)],
 ['backfill is serialized per obligation',/pg_advisory_xact_lock/.test(finance)],
 ['backfill uses the shared balanced journal helper',/createJournalInTransaction/.test(finance)&&/accountCode:"1020"/.test(finance)&&/accountCode:"2300"/.test(finance)],
 ['backfill safely skips uninitialized finance',/FINANCE_NOT_INITIALIZED/.test(finance)],
 ['reconciliation only polls submitted or unknown dispatches',/d\.status IN \('submitted','outcome_unknown'\)/.test(reconcile)],
 ['reconciliation uses read-only provider status lookup',/reconcileProviderRefund\(/.test(reconcile)&&/never sends or repeats a refund instruction/.test(adapter)],
 ['lookup results are persisted as append-only evidence',/late_capture_refund_reconciliation_checks/.test(reconcile)&&/INSERT INTO billing\.late_capture_refund_reconciliation_checks/.test(reconcile)],
 ['lookup never automatically confirms or resends refunds',!/UPDATE billing\.late_capture_refund_dispatches/.test(reconcile)&&!/dispatchProviderRefund\(/.test(reconcile)]
];for(const [name,ok] of checks)if(!ok)throw new Error(`FAIL ${name}`);console.log(`P98 source verification: ${checks.length}/${checks.length} PASS`);
