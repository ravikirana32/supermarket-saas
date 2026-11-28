import { lateCaptureRefundIdempotencyKey,lateCaptureDispatchState,canDispatchLateCaptureRefund } from "../src/billing/late-capture-refund-dispatch-contract.ts";
let passed=0;function check(name,actual,expected){if(JSON.stringify(actual)!==JSON.stringify(expected))throw new Error(`${name}: expected ${expected}, got ${actual}`);passed++;}
const id='123e4567-e89b-42d3-a456-426614174000';
check('stable obligation idempotency',lateCaptureRefundIdempotencyKey(id),'late-capture-refund:123e4567-e89b-42d3-a456-426614174000');
let invalid=false;try{lateCaptureRefundIdempotencyKey('bad');}catch(e){invalid=e.message==='INVALID_LATE_CAPTURE_OBLIGATION_ID';}check('reject invalid obligation id',invalid,true);
check('accepted means submitted not confirmed',lateCaptureDispatchState('accepted'),'submitted');
check('rejected outcome',lateCaptureDispatchState('rejected'),'rejected');
check('unknown outcome stays unknown',lateCaptureDispatchState('unknown'),'outcome_unknown');
const base={obligationStatus:'refund_due',dispatchStatus:'pending',attempts:0,providerConfigured:true};
check('eligible pending obligation dispatches',canDispatchLateCaptureRefund(base),true);
check('confirmed obligation suppressed',canDispatchLateCaptureRefund({...base,obligationStatus:'confirmed'}),false);
check('non-pending dispatch suppressed',canDispatchLateCaptureRefund({...base,dispatchStatus:'outcome_unknown'}),false);
check('attempted dispatch is never auto-resent',canDispatchLateCaptureRefund({...base,attempts:1}),false);
check('missing provider suppressed',canDispatchLateCaptureRefund({...base,providerConfigured:false}),false);
console.log(`P96 late-capture refund dispatch contract: ${passed}/${passed} PASS`);
