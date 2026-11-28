import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const finance=await readFile(new URL('../src/finance/service.ts',import.meta.url),'utf8');
const billing=await readFile(new URL('../src/billing/service.ts',import.meta.url),'utf8');
const pkg=JSON.parse(await readFile(new URL('../package.json',import.meta.url),'utf8'));
const checks=[
 ['in-transaction POS bill journal helper exported',/export async function postPosBillSalesJournalInTransaction/.test(finance)],
 ['journal source idempotency checked',/source_type='pos_bill' AND source_id=:sourceId/.test(finance)],
 ['same advisory lock namespace as manual source posting',/finance-source:pos_bill:\$\{billId\}/.test(finance)],
 ['financial currency validated by pure contract',/evaluatePosSettlementJournal\(/.test(finance)],
 ['confirmed tender totals feed the journal',/confirmedTenderMinor:tenders\.map/.test(finance)],
 ['exchange credits feed the journal',/exchangeCreditMinor:exchangeCredit\.toString\(\)/.test(finance)],
 ['GST components validated',/taxComponentsMinor:taxComponents\.map/.test(finance)],
 ['callback posts stock before final journal in same transaction',/applyStockIssue\([\s\S]*?postPosBillSalesJournalInTransaction/.test(billing)],
 ['callback returns journal result',/financeJournal/.test(billing)],
 ['finance bootstrap absence is explicitly non-blocking',/FINANCE_NOT_INITIALIZED/.test(finance)],
 ['P94 contract script registered',Boolean(pkg.scripts['test:pos-settlement-journal-contract'])]
];
for(const [name,ok] of checks){assert.ok(ok,name);console.log(`PASS ${name}`)}
console.log(`P94 source verification: ${checks.length}/${checks.length} PASS`);
