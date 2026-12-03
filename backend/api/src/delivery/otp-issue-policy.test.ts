import {describe,expect,it} from "vitest";
import {assessDeliveryOtpIssuePolicy,canMarkDeliveryOtpChallengeSent} from "./otp-issue-policy.js";

describe("delivery recipient OTP issuance throttling",()=>{
  it("allows the first challenge",()=>expect(assessDeliveryOtpIssuePolicy(0,null)).toBe("allowed"));
  it("enforces the resend cooldown",()=>expect(assessDeliveryOtpIssuePolicy(1,59)).toBe("cooldown"));
  it("allows resend after the cooldown",()=>expect(assessDeliveryOtpIssuePolicy(1,60)).toBe("allowed"));
  it("blocks a sixth issue in the rolling hour",()=>expect(assessDeliveryOtpIssuePolicy(5,600)).toBe("hourly_limit"));
  it("prioritizes the hourly cap over cooldown",()=>expect(assessDeliveryOtpIssuePolicy(5,5)).toBe("hourly_limit"));
  it("rejects invalid policy inputs",()=>expect(assessDeliveryOtpIssuePolicy(-1,null)).toBe("invalid"));
});


describe("delivery OTP challenge send-state transition",()=>{
  it("allows only a challenge that is still sending to become usable",()=>{
    expect(canMarkDeliveryOtpChallengeSent("sending")).toBe(true);
    expect(canMarkDeliveryOtpChallengeSent("expired")).toBe(false);
    expect(canMarkDeliveryOtpChallengeSent("failed")).toBe(false);
    expect(canMarkDeliveryOtpChallengeSent("sent")).toBe(false);
  });
});
