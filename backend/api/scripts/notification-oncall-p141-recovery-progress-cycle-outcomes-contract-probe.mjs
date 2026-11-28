import { isRecoveryProgressCycleEvent } from '../src/notifications/notification-oncall-recovery-progress-cycle-contract.mjs';
import { normalizeRecoveryProgressCycleOutcome, summarizeRecoveryProgressCycleOutcomes, groupRecoveryProgressCycleOutcomesBySeverity } from '../src/notifications/notification-oncall-recovery-progress-outcome-contract.mjs';
const checks=[];
const add=(name,fn)=>{try{if(!fn())throw new Error('assertion failed');checks.push([name,true]);}catch{checks.push([name,false]);}};
const start='2026-11-01T00:00:00.000Z';
add('recovery completion is included in cycle event vocabulary',()=>isRecoveryProgressCycleEvent('recovery_completed'));
add('empty cycle remains in progress',()=>normalizeRecoveryProgressCycleOutcome([]).outcome==='in_progress');
add('completion marks recovered',()=>normalizeRecoveryProgressCycleOutcome([{eventType:'recovery_completed',occurredAt:start}]).outcome==='recovered');
add('verified closure supersedes recovery',()=>normalizeRecoveryProgressCycleOutcome([{eventType:'recovery_completed',occurredAt:start},{eventType:'recovery_closure_verified',occurredAt:'2026-11-01T00:10:00Z'}]).outcome==='verified');
add('exhaustion marks exhausted',()=>normalizeRecoveryProgressCycleOutcome([{eventType:'recovery_progress_escalation_exhausted',occurredAt:start}]).outcome==='exhausted');
add('explicit reopen marks reopened',()=>normalizeRecoveryProgressCycleOutcome([{eventType:'recovery_completed',occurredAt:start}],{reopenedAt:'2026-11-01T00:10:00Z'}).outcome==='reopened');
const cycles=[
 {outcome:'recovered',severity:'warning',startedAt:start,recoveredAt:'2026-11-01T00:10:00Z'},
 {outcome:'verified',severity:'critical',startedAt:start,recoveredAt:'2026-11-01T00:20:00Z',verifiedAt:'2026-11-01T00:30:00Z'},
 {outcome:'exhausted',severity:'critical',startedAt:start},
 {outcome:'in_progress',severity:'warning',startedAt:start},
 {outcome:'reopened',severity:'warning',startedAt:start},
];
const summary=summarizeRecoveryProgressCycleOutcomes(cycles);
add('outcome counts include all five states',()=>summary.totalCycles===5&&summary.recovered===1&&summary.verified===1&&summary.exhausted===1&&summary.in_progress===1&&summary.reopened===1);
add('recovered and verified outcomes counted separately and together',()=>summary.recoveredOrVerified===2);
add('recovery duration percentile is calculated from completed cycles',()=>summary.timeToRecoveryP50Minutes===15);
add('verified closure duration is calculated independently',()=>summary.timeToVerifiedClosureP50Minutes===30);
add('severity cohorts preserve warning and critical groups',()=>groupRecoveryProgressCycleOutcomesBySeverity(cycles).length===2);
add('invalid outcome rejected',()=>{try{summarizeRecoveryProgressCycleOutcomes([{outcome:'unknown'}]);return false}catch(e){return e.message==='INVALID_RECOVERY_PROGRESS_CYCLE_OUTCOME'}});
add('invalid severity rejected',()=>{try{groupRecoveryProgressCycleOutcomesBySeverity([{outcome:'in_progress',severity:'major'}]);return false}catch(e){return e.message==='INVALID_RECOVERY_PROGRESS_CYCLE_SEVERITY'}});
for(const [name,ok] of checks)console.log(`${ok?'PASS':'FAIL'} ${name}`);
if(checks.some(([,ok])=>!ok))process.exit(1);
console.log(`P141 recovery cycle outcome contract: ${checks.length}/${checks.length} PASS`);
