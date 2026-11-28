import assert from 'node:assert/strict';
import { evaluatePaymentStatusEvidence } from '../src/billing/payment-status-convergence-contract.ts';
const incoming={providerReference:'ref-1234',providerEventId:'evt-1234'};
const cases=[
 ['no snapshot',null,'compatible'],
 ['unknown snapshot',{status:'unknown',providerReference:null,providerEventId:null},'compatible'],
 ['processing snapshot',{status:'processing',providerReference:null,providerEventId:null},'compatible'],
 ['not found snapshot',{status:'not_found',providerReference:null,providerEventId:null},'compatible'],
 ['matching confirmed snapshot',{status:'confirmed',providerReference:'ref-1234',providerEventId:'evt-1234'},'compatible'],
 ['confirmed without optional ids',{status:'confirmed',providerReference:null,providerEventId:null},'compatible'],
 ['failed snapshot',{status:'failed',providerReference:'ref-1234',providerEventId:'evt-1234'},'reconciliation_required'],
 ['reference mismatch',{status:'confirmed',providerReference:'other-ref',providerEventId:'evt-1234'},'reconciliation_required'],
 ['event mismatch',{status:'confirmed',providerReference:'ref-1234',providerEventId:'other-event'},'reconciliation_required'],
 ['reference mismatch even while processing',{status:'processing',providerReference:'other-ref',providerEventId:null},'reconciliation_required'],
];
for(const [name,snapshot,expected] of cases){assert.equal(evaluatePaymentStatusEvidence(snapshot,incoming),expected,name);}
console.log(`Payment status convergence contract: ${cases.length}/${cases.length} PASS`);
