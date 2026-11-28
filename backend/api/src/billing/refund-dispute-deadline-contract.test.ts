import { describe, expect, it } from "vitest";
import { classifyRefundDisputeDeadline } from "./refund-dispute-deadline-contract.js";

describe("refund dispute deadline classification", () => {
 const now = new Date("2026-11-25T12:00:00.000Z");
 it("classifies overdue evidence", () => expect(classifyRefundDisputeDeadline(new Date(now.getTime()-1),now)).toBe("overdue"));
 it("classifies the 24 hour window", () => expect(classifyRefundDisputeDeadline(new Date(now.getTime()+24*3600000),now)).toBe("due_24h"));
 it("classifies the 72 hour window", () => expect(classifyRefundDisputeDeadline(new Date(now.getTime()+72*3600000),now)).toBe("due_72h"));
 it("ignores deadlines beyond 72 hours", () => expect(classifyRefundDisputeDeadline(new Date(now.getTime()+73*3600000),now)).toBeNull());
 it("rejects invalid dates", () => expect(classifyRefundDisputeDeadline(new Date("invalid"),now)).toBeNull());
});
