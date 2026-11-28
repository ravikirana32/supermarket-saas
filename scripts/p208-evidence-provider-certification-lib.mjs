import { createHash, randomUUID } from 'node:crypto';

const safeText = (value, max=160) => String(value ?? '').trim().slice(0,max);
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const safeKey = key => {
  if (typeof key !== 'string' || key.length < 8 || key.length > 900 || key.startsWith('/') || key.includes('\\') || /[\x00-\x1f\x7f]/.test(key)) throw new Error('EVIDENCE_OBJECT_KEY_INVALID');
  const parts = key.split('/');
  if (parts.length < 3 || parts.some(part => !part || part === '.' || part === '..')) throw new Error('EVIDENCE_OBJECT_KEY_INVALID');
  if (!/^[a-zA-Z0-9_-]{1,80}$/.test(parts[0])) throw new Error('EVIDENCE_OBJECT_KEY_INVALID');
  return key;
};
const safeVersion = version => {
  if (typeof version !== 'string' || !/^[A-Za-z0-9._:-]{1,180}$/.test(version)) throw new Error('EVIDENCE_OBJECT_VERSION_INVALID');
  return version;
};

export function assertProviderDeletionEligible(metadata, expected, { now=Date.now() }={}) {
  if (!metadata || !expected || metadata.sha256 !== expected.sha256 || Number(metadata.bytes) !== Number(expected.bytes) || metadata.versionId !== expected.versionId) throw new Error('PROVIDER_DELETE_METADATA_MISMATCH');
  if (metadata.legalHold === true) throw new Error('PROVIDER_DELETE_LEGAL_HOLD');
  const until = metadata.retainUntil ? Date.parse(metadata.retainUntil) : null;
  if (until !== null && Number.isFinite(until) && until > now) throw new Error('PROVIDER_DELETE_RETENTION_ACTIVE');
  return true;
}

export function createEvidenceObjectProviderClient({ baseUrl, token, fetchImpl=globalThis.fetch, timeoutMs=8000, allowInsecureLocalhost=false }={}) {
  if (typeof fetchImpl !== 'function') throw new Error('PROVIDER_FETCH_REQUIRED');
  let base;
  try { base = new URL(baseUrl); } catch { throw new Error('PROVIDER_BASE_URL_INVALID'); }
  const localhost = ['localhost','127.0.0.1','::1'].includes(base.hostname);
  if (base.protocol !== 'https:' && !(allowInsecureLocalhost && base.protocol === 'http:' && localhost)) throw new Error('PROVIDER_HTTPS_REQUIRED');
  if (base.username || base.password || base.search || base.hash) throw new Error('PROVIDER_BASE_URL_MUST_NOT_CONTAIN_CREDENTIALS');
  if (!safeText(token,1000)) throw new Error('PROVIDER_TOKEN_REQUIRED');
  if (!Number.isInteger(timeoutMs) || timeoutMs < 100 || timeoutMs > 60000) throw new Error('PROVIDER_TIMEOUT_INVALID');

  const endpoint = (key, versionId) => {
    const url = new URL(base.toString());
    const prefix = url.pathname.replace(/\/$/,'');
    url.pathname = `${prefix}/v1/objects/${key.split('/').map(encodeURIComponent).join('/')}`;
    if (versionId) url.searchParams.set('versionId', safeVersion(versionId));
    return url;
  };
  async function request(url, init={}) {
    let response;
    try {
      response = await fetchImpl(url, { ...init, signal: AbortSignal.timeout(timeoutMs), headers: {
        authorization: `Bearer ${token}`,
        ...(init.headers ?? {})
      }});
    } catch (error) {
      if (error?.name === 'TimeoutError' || error?.name === 'AbortError') throw new Error('PROVIDER_REQUEST_TIMEOUT');
      throw new Error('PROVIDER_NETWORK_FAILURE');
    }
    return response;
  }

  return Object.freeze({
    endpointOrigin: base.origin,
    async put({ objectKey, bytes, idempotencyKey }) {
      safeKey(objectKey);
      if (!(bytes instanceof Uint8Array) || bytes.byteLength < 1) throw new Error('PROVIDER_OBJECT_BYTES_REQUIRED');
      if (typeof idempotencyKey !== 'string' || !/^[A-Za-z0-9._:-]{8,180}$/.test(idempotencyKey)) throw new Error('PROVIDER_IDEMPOTENCY_KEY_INVALID');
      const digest = sha256(bytes);
      const response = await request(endpoint(objectKey), { method:'PUT', body:bytes, headers:{
        'content-type':'application/octet-stream',
        'if-none-match':'*',
        'x-content-sha256':digest,
        'x-content-length':String(bytes.byteLength),
        'idempotency-key':idempotencyKey
      }});
      if (response.status === 409 || response.status === 412) throw new Error('PROVIDER_OBJECT_CONFLICT');
      if (response.status !== 200 && response.status !== 201) throw new Error('PROVIDER_PUT_REJECTED');
      let body;
      try { body = await response.json(); } catch { throw new Error('PROVIDER_PUT_RESPONSE_INVALID'); }
      const versionId = safeVersion(body.versionId);
      return { objectKey, versionId, sha256:digest, bytes:bytes.byteLength, idempotencyKey };
    },
    async head({ objectKey, versionId }) {
      safeKey(objectKey);
      const response = await request(endpoint(objectKey, versionId), { method:'HEAD' });
      if (response.status === 404) return null;
      if (response.status !== 200) throw new Error('PROVIDER_HEAD_REJECTED');
      const legalHoldHeader=response.headers.get('x-object-legal-hold');
      const retentionHeader=response.headers.get('x-object-retain-until');
      const metadata = {
        sha256:response.headers.get('x-object-sha256'),
        bytes:Number(response.headers.get('x-object-bytes')),
        versionId:response.headers.get('x-object-version-id'),
        legalHold:legalHoldHeader === 'true',
        retainUntil:retentionHeader?.trim() || null
      };
      if (!/^[a-f0-9]{64}$/.test(metadata.sha256 ?? '') || !Number.isSafeInteger(metadata.bytes) || metadata.bytes < 1 || !metadata.versionId || !['true','false'].includes(legalHoldHeader) || retentionHeader === null || (metadata.retainUntil && !Number.isFinite(Date.parse(metadata.retainUntil)))) throw new Error('PROVIDER_HEAD_METADATA_INVALID');
      safeVersion(metadata.versionId);
      return metadata;
    },
    async deleteVersion({ objectKey, expected, now=Date.now() }) {
      safeKey(objectKey);
      const metadata = await this.head({ objectKey, versionId:expected?.versionId });
      if (!metadata) return { deleted:false, reason:'OBJECT_NOT_FOUND' };
      assertProviderDeletionEligible(metadata, expected, { now });
      const response = await request(endpoint(objectKey, metadata.versionId), { method:'DELETE', headers:{'if-match':metadata.versionId} });
      if (response.status !== 204) throw new Error('PROVIDER_VERSION_DELETE_REJECTED');
      return { deleted:true, objectKey, versionId:metadata.versionId };
    }
  });
}

export async function runEvidenceProviderSandboxCertification(client, { tenantId, providerCode, now=()=>new Date() }={}) {
  if (!client?.put || !client?.head || !client?.deleteVersion) throw new Error('PROVIDER_CLIENT_INVALID');
  if (!/^[0-9a-f-]{36}$/i.test(tenantId ?? '')) throw new Error('PROVIDER_CERT_TENANT_INVALID');
  if (!/^[a-z][a-z0-9_-]{1,63}$/.test(providerCode ?? '')) throw new Error('PROVIDER_CERT_CODE_INVALID');
  const startedAt=now().toISOString();
  const objectKey=`${tenantId}/.provider-cert/${randomUUID()}.bin`;
  const bytes=Buffer.from(`supermarket-provider-certification:${tenantId}:${providerCode}:${randomUUID()}`);
  const expectedSha256=sha256(bytes);
  const idempotencyKey=`p208-${randomUUID()}`;
  const checks=[];
  const check=async (name, fn) => {
    try { const evidence=await fn(); checks.push({name,status:'PASS',evidence}); }
    catch (error) { checks.push({name,status:'FAIL',errorCode:safeText(error?.message ?? 'UNKNOWN').replace(/[^A-Z0-9_:-]/g,'_')}); }
  };
  let stored=null;
  await check('conditional_put', async()=>{
    stored=await client.put({objectKey,bytes,idempotencyKey});
    if(stored.sha256!==expectedSha256||stored.bytes!==bytes.byteLength||!stored.versionId) throw new Error('PUT_RECEIPT_MISMATCH');
    return {versionId:stored.versionId,sha256:stored.sha256,bytes:stored.bytes};
  });
  let metadata=null;
  await check('head_metadata_parity', async()=>{
    if(!stored) throw new Error('PUT_NOT_CONFIRMED');
    metadata=await client.head({objectKey,versionId:stored.versionId});
    if(!metadata||metadata.sha256!==expectedSha256||metadata.bytes!==bytes.byteLength||metadata.versionId!==stored.versionId) throw new Error('HEAD_METADATA_MISMATCH');
    return {versionId:metadata.versionId,sha256:metadata.sha256,bytes:metadata.bytes};
  });
  await check('immutable_version_conflict', async()=>{
    if(!stored) throw new Error('PUT_NOT_CONFIRMED');
    try {
      await client.put({objectKey,bytes:Buffer.from('different-evidence'),idempotencyKey:`${idempotencyKey}-conflict`});
      throw new Error('IMMUTABLE_OBJECT_OVERWRITE_ACCEPTED');
    } catch(error) {
      if(error.message!=='PROVIDER_OBJECT_CONFLICT') throw error;
    }
    return {overwriteRejected:true,versionId:stored.versionId};
  });
  await check('retention_and_legal_hold_delete_guard', async()=>{
    if(!metadata) throw new Error('HEAD_NOT_CONFIRMED');
    try { assertProviderDeletionEligible({...metadata,legalHold:true},{sha256:expectedSha256,bytes:bytes.byteLength,versionId:stored.versionId}); throw new Error('LEGAL_HOLD_DELETE_NOT_BLOCKED'); }
    catch(error) { if(error.message!=='PROVIDER_DELETE_LEGAL_HOLD') throw error; }
    try { assertProviderDeletionEligible({...metadata,retainUntil:new Date(Date.parse(now().toISOString())+60000).toISOString()},{sha256:expectedSha256,bytes:bytes.byteLength,versionId:stored.versionId},{now:Date.parse(now().toISOString())}); throw new Error('RETENTION_DELETE_NOT_BLOCKED'); }
    catch(error) { if(error.message!=='PROVIDER_DELETE_RETENTION_ACTIVE') throw error; }
    return {legalHoldBlocked:true,retentionBlocked:true};
  });
  await check('version_specific_delete', async()=>{
    if(!stored||!metadata) throw new Error('OBJECT_NOT_VERIFIED');
    const result=await client.deleteVersion({objectKey,expected:{sha256:expectedSha256,bytes:bytes.byteLength,versionId:stored.versionId},now:Date.parse(now().toISOString())});
    if(!result.deleted||result.versionId!==stored.versionId) throw new Error('VERSION_DELETE_NOT_CONFIRMED');
    return {deleted:true,versionId:result.versionId};
  });
  const completedAt=now().toISOString();
  const passed=checks.filter(x=>x.status==='PASS').length;
  const summary={schemaVersion:1,tenantId,providerCode,status:passed===checks.length?'CERTIFIED':'FAILED',startedAt,completedAt,checkCount:checks.length,passed,failed:checks.length-passed,checks,productionEnabled:false,endpointOrigin:client.endpointOrigin??null};
  summary.certificateSha256=sha256(Buffer.from(JSON.stringify(summary)));
  return summary;
}

export function buildProviderCertificationGate({ latestCertification=null, providerConfigured=false, securityApproval=false }={}) {
  const certificateValid=latestCertification?.status==='CERTIFIED'&&/^[a-f0-9]{64}$/.test(latestCertification?.certificateSha256??'');
  return {
    status:providerConfigured&&certificateValid&&securityApproval?'REVIEW_REQUIRED':'BLOCKED',
    providerConfigured:providerConfigured===true,
    sandboxCertified:certificateValid,
    securityApproval:securityApproval===true,
    productionEnabled:false,
    blockers:[
      ...(!providerConfigured?['PROVIDER_NOT_CONFIGURED']:[]),
      ...(!certificateValid?['SANDBOX_CERTIFICATION_MISSING_OR_INVALID']:[]),
      ...(!securityApproval?['SECURITY_APPROVAL_REQUIRED']:[])
    ]
  };
}
