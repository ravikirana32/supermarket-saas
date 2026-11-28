const ACTIVE = new Set(['queued','assigned','in_progress','pending_verification']);
const TRANSITIONS = {
 queued: new Set(['assigned','cancelled']),
 assigned: new Set(['assigned','in_progress','cancelled']),
 in_progress: new Set(['pending_verification','cancelled']),
 pending_verification: new Set(['in_progress','verified','rejected']),
 rejected: new Set(['assigned','cancelled']),
 verified: new Set(),
 cancelled: new Set(),
};
export function isActiveManualRepairStatus(status) { return ACTIVE.has(status); }
export function canCreateManualRepair({ caseStatus='open', existingActiveTask=false }={}) {
 if (caseStatus !== 'open') return {allowed:false, reason:'discrepancy_case_not_open'};
 if (existingActiveTask) return {allowed:false, reason:'active_manual_repair_exists'};
 return {allowed:true, reason:'manual_repair_allowed'};
}
export function canTransitionManualRepair({from,to,actorId,assigneeId,reviewerId,hasEvidence=false,note=''}={}) {
 if (!TRANSITIONS[from]?.has(to)) return {allowed:false,reason:'invalid_transition'};
 if (to === 'in_progress' && (!assigneeId || actorId !== assigneeId)) return {allowed:false,reason:'assignee_required'};
 if (to === 'pending_verification' && (!hasEvidence || String(note).trim().length < 8)) return {allowed:false,reason:'evidence_and_submission_note_required'};
 if (to === 'verified' && (!reviewerId || reviewerId === assigneeId || String(note).trim().length < 8)) return {allowed:false,reason:'independent_reviewer_and_note_required'};
 if (to === 'rejected' && (!reviewerId || reviewerId === assigneeId || String(note).trim().length < 8)) return {allowed:false,reason:'independent_reviewer_and_note_required'};
 return {allowed:true,reason:'transition_allowed'};
}
export function isManualRepairOverdue({status,dueAt,now=new Date()}={}) {
 if (!isActiveManualRepairStatus(status) || !dueAt) return false;
 const due = new Date(dueAt);
 if (Number.isNaN(due.getTime())) throw new Error('INVALID_MANUAL_REPAIR_DUE_AT');
 return due.getTime() < new Date(now).getTime();
}
export function normalizeManualRepairEvidence(input={}) {
 const title=String(input.title??'').trim(), description=String(input.description??'').trim();
 const type=String(input.evidenceType??input.evidence_type??'note');
 if (!['note','log_reference','file_reference','change_reference','verification_reference'].includes(type)) throw new Error('INVALID_EVIDENCE_TYPE');
 if (title.length<3 || title.length>200 || description.length<8 || description.length>2000) throw new Error('INVALID_EVIDENCE_METADATA');
 const uri=input.referenceUri??input.reference_uri??null;
 if (uri!==null && (typeof uri!=='string' || uri.length>2048)) throw new Error('INVALID_EVIDENCE_REFERENCE');
 const digest=input.contentSha256??input.content_sha256??null;
 if (digest!==null && !/^[a-f0-9]{64}$/.test(digest)) throw new Error('INVALID_EVIDENCE_DIGEST');
 return {evidenceType:type,title,description,referenceUri:uri,contentSha256:digest};
}
export function manualRepairQueueSummary(tasks=[],now=new Date()) {
 const summary={queued:0,assigned:0,inProgress:0,pendingVerification:0,verified:0,rejected:0,cancelled:0,overdue:0};
 for (const task of tasks) {
  const key=({in_progress:'inProgress',pending_verification:'pendingVerification'})[task.status]??task.status;
  if (Object.hasOwn(summary,key)) summary[key]++;
  if (isManualRepairOverdue({status:task.status,dueAt:task.dueAt??task.due_at,now})) summary.overdue++;
 }
 return summary;
}
