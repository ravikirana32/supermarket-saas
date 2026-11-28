const safe = (value, minOrMax=1, max) => { const min=max===undefined?1:minOrMax; const upper=max===undefined?minOrMax:max; return typeof value==='string'&&value.trim().length>=min&&value.trim().length<=upper; };
const timestamp = value => {
  const n = Date.parse(value ?? '');
  return Number.isFinite(n) ? n : null;
};

export function validateSecretReference(reference) {
  if (!safe(reference, 320) || /\s/.test(reference)) throw new Error('PROVIDER_SECRET_REFERENCE_INVALID');
  if (!/^(vault|aws-sm|gcp-sm|azure-kv):\/\/[A-Za-z0-9._/-]{3,280}(?:#[A-Za-z0-9._-]{1,64})?$/.test(reference)) {
    throw new Error('PROVIDER_SECRET_REFERENCE_INVALID');
  }
  let parsed;
  try { parsed=new URL(reference); } catch { throw new Error('PROVIDER_SECRET_REFERENCE_INVALID'); }
  const segments=[parsed.hostname,...parsed.pathname.split('/').filter(Boolean)];
  if (!parsed.hostname || parsed.hostname==='.' || parsed.hostname==='..' || segments.some(part=>part==='.'||part==='..')) {
    throw new Error('PROVIDER_SECRET_REFERENCE_INVALID');
  }
  return reference;
}

export function validateProviderEndpoint(value) {
  let url;
  try { url = new URL(value); } catch { throw new Error('PROVIDER_ENDPOINT_INVALID'); }
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || url.pathname !== '/') {
    throw new Error('PROVIDER_ENDPOINT_MUST_BE_HTTPS_ORIGIN_ONLY');
  }
  return url.origin;
}

function requireActor(actor, permission, { now=Date.now(), separateFrom=[] }={}) {
  if (!safe(actor?.tenantId, 64) || !safe(actor?.actorId, 128)) throw new Error('PROVIDER_ACTOR_CONTEXT_REQUIRED');
  if (!Array.isArray(actor.permissions) || !actor.permissions.includes(permission)) throw new Error('PROVIDER_PERMISSION_REQUIRED');
  if (actor.mfaVerified !== true) throw new Error('PROVIDER_MFA_REQUIRED');
  const stepUp = timestamp(actor.stepUpAt);
  if (stepUp === null || now-stepUp < 0 || now-stepUp > 10*60_000) throw new Error('PROVIDER_STEP_UP_REQUIRED');
  if (separateFrom.some(id => id && id === actor.actorId)) throw new Error('PROVIDER_SEPARATION_OF_DUTIES_REQUIRED');
}

export function assertCurrentCertification(certificate, { tenantId, providerCode, now=Date.now(), maxAgeMs=30*86400_000 }={}) {
  if (!certificate || certificate.tenantId !== tenantId || certificate.providerCode !== providerCode || certificate.status !== 'CERTIFIED') {
    throw new Error('PROVIDER_CERTIFICATION_REQUIRED');
  }
  const completed = timestamp(certificate.completedAt);
  if (completed === null || completed > now || now-completed > maxAgeMs) throw new Error('PROVIDER_CERTIFICATION_STALE');
  return true;
}

export function prepareProviderRegistration(input, actor, certificate, { now=Date.now() }={}) {
  requireActor(actor, 'platform.evidence_audit.provider.register', { now });
  const providerCode = String(input?.providerCode ?? '').trim();
  if (!/^[a-z][a-z0-9_-]{1,63}$/.test(providerCode)) throw new Error('PROVIDER_CODE_INVALID');
  if (!safe(input?.displayName, 120)) throw new Error('PROVIDER_DISPLAY_NAME_REQUIRED');
  if (input.secretValue !== undefined || input.token !== undefined || input.password !== undefined) throw new Error('RAW_PROVIDER_SECRET_NOT_ACCEPTED');
  const endpointOrigin = validateProviderEndpoint(input.endpointOrigin);
  const secretReference = validateSecretReference(input.secretReference);
  if (!safe(input?.reason, 12, 500)) throw new Error('PROVIDER_REASON_REQUIRED');
  assertCurrentCertification(certificate, { tenantId: actor.tenantId, providerCode, now });
  return {
    tenantId: actor.tenantId, providerCode, displayName: input.displayName.trim(), endpointOrigin,
    secretReference, certificationId: certificate.id, requestedBy: actor.actorId,
    status: 'PENDING_REVIEW', revision: 2, requestId: input.requestId,
    reason: input.reason.trim(), createdAt: new Date(now).toISOString()
  };
}

export function approveProviderRegistration(provider, credential, actor, certificate, { now=Date.now() }={}) {
  requireActor(actor, 'platform.evidence_audit.provider.approve', { now, separateFrom:[provider?.requestedBy, credential?.requestedBy] });
  if (!provider || provider.status !== 'PENDING_REVIEW' || !credential || credential.status !== 'PENDING') throw new Error('PROVIDER_REGISTRATION_NOT_PENDING');
  if (provider.tenantId !== actor.tenantId || credential.tenantId !== actor.tenantId) throw new Error('PROVIDER_TENANT_MISMATCH');
  assertCurrentCertification(certificate, { tenantId:provider.tenantId, providerCode:provider.providerCode, now });
  return {
    provider: { ...provider, status:'ACTIVE', activeCredentialId:credential.id, pendingCredentialId:null,
      approvedBy:actor.actorId, approvedAt:new Date(now).toISOString(), revision:provider.revision+1 },
    credential: { ...credential, status:'ACTIVE', activatedBy:actor.actorId, activatedAt:new Date(now).toISOString() }
  };
}

export function prepareCredentialRotation(provider, input, actor, { now=Date.now() }={}) {
  requireActor(actor, 'platform.evidence_audit.provider.rotate', { now });
  if (!provider || provider.tenantId !== actor.tenantId || provider.status !== 'ACTIVE') throw new Error('PROVIDER_NOT_ACTIVE');
  if (input.expectedRevision !== provider.revision) throw new Error('PROVIDER_REVISION_CONFLICT');
  if (input.secretValue !== undefined || input.token !== undefined || input.password !== undefined) throw new Error('RAW_PROVIDER_SECRET_NOT_ACCEPTED');
  const secretReference = validateSecretReference(input.secretReference);
  if (secretReference === provider.activeSecretReference) throw new Error('PROVIDER_SECRET_REFERENCE_UNCHANGED');
  if (!safe(input.reason, 12, 500)) throw new Error('PROVIDER_REASON_REQUIRED');
  return {
    provider: { ...provider, pendingCredentialId:input.credentialId, revision:provider.revision+1 },
    credential: { id:input.credentialId, tenantId:provider.tenantId, providerCode:provider.providerCode,
      secretReference, status:'PENDING', requestedBy:actor.actorId, reason:input.reason.trim(), createdAt:new Date(now).toISOString() }
  };
}

export function activateCredentialRotation(provider, currentCredential, pendingCredential, input, actor, certificate, { now=Date.now() }={}) {
  requireActor(actor, 'platform.evidence_audit.provider.rotate', { now, separateFrom:[pendingCredential?.requestedBy] });
  if (!provider || provider.tenantId !== actor.tenantId || provider.status !== 'ACTIVE') throw new Error('PROVIDER_NOT_ACTIVE');
  if (input.expectedRevision !== provider.revision) throw new Error('PROVIDER_REVISION_CONFLICT');
  if (!pendingCredential || pendingCredential.status !== 'PENDING' || provider.pendingCredentialId !== pendingCredential.id) throw new Error('PROVIDER_ROTATION_NOT_PENDING');
  assertCurrentCertification(certificate, { tenantId:provider.tenantId, providerCode:provider.providerCode, now });
  return {
    provider: { ...provider, activeCredentialId:pendingCredential.id, activeSecretReference:pendingCredential.secretReference,
      pendingCredentialId:null, revision:provider.revision+1, credentialsRotatedAt:new Date(now).toISOString() },
    previousCredential: currentCredential ? { ...currentCredential, status:'RETIRED', retiredAt:new Date(now).toISOString() } : null,
    credential: { ...pendingCredential, status:'ACTIVE', activatedBy:actor.actorId, activatedAt:new Date(now).toISOString() }
  };
}

export function revokeProvider(provider, input, actor, { now=Date.now() }={}) {
  requireActor(actor, 'platform.evidence_audit.provider.revoke', { now });
  if (!provider || provider.tenantId !== actor.tenantId || !['ACTIVE','PENDING_REVIEW'].includes(provider.status)) throw new Error('PROVIDER_NOT_REVOCABLE');
  if (input.expectedRevision !== provider.revision) throw new Error('PROVIDER_REVISION_CONFLICT');
  if (!safe(input.reason, 12, 500)) throw new Error('PROVIDER_REASON_REQUIRED');
  return {
    ...provider, status:'REVOKED', activeCredentialId:null, activeSecretReference:null, pendingCredentialId:null,
    revokedBy:actor.actorId, revokedAt:new Date(now).toISOString(), revocationReason:input.reason.trim(), revision:provider.revision+1
  };
}

export function detectProviderOperationalIncidents({ heartbeats=[], deadLetters=[], integrityRuns=[], now=Date.now(), staleAfterSeconds=90, deadLetterThreshold=5 }={}) {
  const incidents=[];
  for (const beat of heartbeats) {
    const at=timestamp(beat.heartbeatAt);
    if (at===null || now-at>staleAfterSeconds*1000) incidents.push({
      source:'AUDIT_WORKER', signalCode:'AUDIT_WORKER_HEARTBEAT_STALE', severity:'HIGH',
      sourceReference:String(beat.workerId ?? 'unknown'), summary:'Audit integrity worker heartbeat is stale or missing',
      idempotencyKey:`audit-worker-stale:${beat.tenantId}:${beat.workerId ?? 'unknown'}`
    });
    if (beat.state==='DEGRADED') incidents.push({
      source:'AUDIT_WORKER', signalCode:'AUDIT_WORKER_DEGRADED', severity:'HIGH',
      sourceReference:String(beat.workerId ?? 'unknown'), summary:'Audit integrity worker reports a degraded state',
      idempotencyKey:`audit-worker-degraded:${beat.tenantId}:${beat.workerId ?? 'unknown'}`
    });
  }
  const dead = deadLetters.filter(row=>row.status==='dead_letter');
  if (dead.length>=deadLetterThreshold && deadLetterThreshold>0) incidents.push({
    source:'AUDIT_OUTBOX', signalCode:'AUDIT_OUTBOX_DEAD_LETTER_THRESHOLD', severity:'CRITICAL',
    sourceReference:'tenant-outbox', summary:`Audit delivery outbox has ${dead.length} dead-letter items`,
    idempotencyKey:`audit-outbox-dead-letter:${dead[0]?.tenantId ?? 'tenant'}:${Math.floor(now/300000)}`
  });
  const failed=integrityRuns.find(run=>run.status==='FAILED');
  if (failed) incidents.push({
    source:'AUDIT_INTEGRITY', signalCode:'AUDIT_CHAIN_INTEGRITY_FAILED', severity:'CRITICAL',
    sourceReference:String(failed.id ?? failed.runId ?? 'unknown'), summary:'Audit chain integrity verification failed',
    idempotencyKey:`audit-integrity-failed:${failed.tenantId}:${failed.id ?? failed.runId}`
  });
  return incidents;
}

const transitions={ OPEN:['ACKNOWLEDGED'], ACKNOWLEDGED:['MITIGATING','RESOLVED'], MITIGATING:['RESOLVED'], RESOLVED:['CLOSED'] };
export function transitionProviderIncident(incident, input, actor, { now=Date.now() }={}) {
  requireActor(actor, 'platform.evidence_audit.incident.manage', { now });
  if (!incident || incident.tenantId!==actor.tenantId) throw new Error('INCIDENT_TENANT_MISMATCH');
  if (input.expectedRevision!==incident.revision) throw new Error('INCIDENT_REVISION_CONFLICT');
  if (!transitions[incident.status]?.includes(input.nextStatus)) throw new Error('INCIDENT_TRANSITION_NOT_ALLOWED');
  if (!safe(input.reason, 8, 500)) throw new Error('INCIDENT_REASON_REQUIRED');
  return { ...incident, status:input.nextStatus, revision:incident.revision+1,
    acknowledgedBy:input.nextStatus==='ACKNOWLEDGED'?actor.actorId:incident.acknowledgedBy,
    resolvedBy:input.nextStatus==='RESOLVED'?actor.actorId:incident.resolvedBy,
    closedBy:input.nextStatus==='CLOSED'?actor.actorId:incident.closedBy,
    updatedAt:new Date(now).toISOString(), lastReason:input.reason.trim() };
}