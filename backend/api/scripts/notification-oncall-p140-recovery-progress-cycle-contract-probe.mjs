import { groupRecoveryProgressEventsByCycle, isRecoveryProgressCycleEvent, summarizeRecoveryProgressCycle } from '../src/notifications/notification-oncall-recovery-progress-cycle-contract.mjs';
const a='11111111-1111-4111-8111-111111111111';
const b='22222222-2222-4222-8222-222222222222';
const events=[
 {cycleId:a,findingId:'finding-1',eventType:'recovery_progress_overdue',occurredAt:'2026-01-01T00:00:00Z'},
 {cycleId:b,findingId:'finding-1',eventType:'recovery_progress_overdue',occurredAt:'2026-01-02T00:00:00Z'},
 {cycleId:a,findingId:'finding-1',eventType:'recovery_progress_escalated',occurredAt:'2026-01-01T00:10:00Z'},
 {cycleId:b,findingId:'finding-1',eventType:'recovery_progress_escalated',occurredAt:'2026-01-02T00:30:00Z'},
 {cycleId:a,findingId:'finding-1',eventType:'recovery_progress_escalation_acknowledged',occurredAt:'2026-01-01T00:20:00Z'},
 {cycleId:b,findingId:'finding-1',eventType:'recovery_progress_escalation_acknowledged',occurredAt:'2026-01-02T00:45:00Z'},
 {cycleId:a,findingId:'finding-1',eventType:'recovery_progress_updated',occurredAt:'2026-01-01T00:25:00Z'},
];
const cycles=groupRecoveryProgressEventsByCycle(events);
const summaries=cycles.map(summarizeRecoveryProgressCycle);
const checks=[
 ['recognizes progress lifecycle events',isRecoveryProgressCycleEvent('recovery_progress_overdue')&&!isRecoveryProgressCycleEvent('created')],
 ['groups events by durable cycle rather than finding',cycles.length===2],
 ['retains same finding across distinct cycles',cycles.every(c=>c.findingId==='finding-1')],
 ['keeps first cycle escalation duration isolated',summaries.find(c=>c.cycleId===a)?.overdueToEscalationMinutes===10],
 ['keeps second cycle escalation duration isolated',summaries.find(c=>c.cycleId===b)?.overdueToEscalationMinutes===30],
 ['keeps acknowledgement duration paired within cycle',summaries.find(c=>c.cycleId===a)?.escalationToAcknowledgementMinutes===10],
 ['does not combine events across cycles',summaries.find(c=>c.cycleId===b)?.eventCount===3],
 ['sorts cycle events chronologically',cycles.find(c=>c.cycleId===a)?.events[0].eventType==='recovery_progress_overdue'],
 ['rejects missing cycle identity',(()=>{try{groupRecoveryProgressEventsByCycle([{findingId:'x',eventType:'recovery_progress_overdue'}]);return false}catch(e){return e.message==='RECOVERY_PROGRESS_CYCLE_ID_REQUIRED'}})()],
 ['returns null durations for incomplete cycles',summarizeRecoveryProgressCycle({cycleId:a,findingId:'x',events:[]}).overdueToEscalationMinutes===null],
 ['clamps out-of-order event durations to zero',summarizeRecoveryProgressCycle({cycleId:a,findingId:'x',events:[{eventType:'recovery_progress_overdue',occurredAt:'2026-01-02T00:00:00Z'},{eventType:'recovery_progress_escalated',occurredAt:'2026-01-01T00:00:00Z'}]}).overdueToEscalationMinutes===0],
 ['includes closure verification in cycle events',isRecoveryProgressCycleEvent('recovery_closure_verified')]
];
for(const [name,ok] of checks)console.log(`${ok?'PASS':'FAIL'} ${name}`);
if(checks.some(([,ok])=>!ok))process.exit(1);
console.log(`P140 recovery progress cycle contract: ${checks.length}/${checks.length} PASS`);
