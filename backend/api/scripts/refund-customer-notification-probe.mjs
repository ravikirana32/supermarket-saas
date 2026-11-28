import assert from "node:assert/strict";
import { refundCustomerNotificationChannel, refundCustomerNotificationKey } from "../src/billing/refund-customer-notification-contract.ts";

const id="9f2e0d9a-9c2a-4d80-9e37-41b8e89c48c1";
assert.equal(refundCustomerNotificationKey(id,"confirmed"),`pos-refund-status:${id}:confirmed`);
assert.equal(refundCustomerNotificationKey(id,"failed"),`pos-refund-status:${id}:failed`);
assert.equal(refundCustomerNotificationKey(id,"confirmed"),refundCustomerNotificationKey(id,"confirmed"));
assert.throws(()=>refundCustomerNotificationKey("not-a-uuid","confirmed"),/INVALID_REFUND_INTENT_ID/);
assert.equal(refundCustomerNotificationChannel("a@example.test","+919876543210"),"email");
assert.equal(refundCustomerNotificationChannel(null,"+919876543210"),"sms");
assert.equal(refundCustomerNotificationChannel(null,null),null);
assert.throws(()=>refundCustomerNotificationKey(id,"pending"),/INVALID_REFUND_NOTIFICATION_STATUS/);
console.log("P86 refund notification identity/channel contract: 8/8 PASS");
