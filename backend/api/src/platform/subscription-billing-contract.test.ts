import { describe, expect, it } from "vitest";
import { calculateNextBillingPeriod, classifySubscriptionReminder } from "./subscription-billing-service.js";

describe("P275 subscription billing contracts",()=>{
 it("rolls monthly renewal from a month-end without overflowing into the following month",()=>{
  const period=calculateNextBillingPeriod(new Date("2026-01-31T00:00:00.000Z"),"monthly");
  expect(period.from.toISOString()).toBe("2026-01-31T00:00:00.000Z");
  expect(period.to.toISOString()).toBe("2026-02-28T00:00:00.000Z");
 });
 it("preserves leap-day annual renewal using the last valid day",()=>{
  const period=calculateNextBillingPeriod(new Date("2024-02-29T00:00:00.000Z"),"yearly");
  expect(period.to.toISOString()).toBe("2025-02-28T00:00:00.000Z");
 });
 it("classifies the three-day and one-day pre-due reminder windows",()=>{
  const now=new Date("2026-11-29T00:00:00.000Z");
  expect(classifySubscriptionReminder(new Date("2026-12-01T12:00:00.000Z"),null,now)).toBe("invoice_due_3d");
  expect(classifySubscriptionReminder(new Date("2026-11-29T12:00:00.000Z"),null,now)).toBe("invoice_due_1d");
 });
 it("classifies past-due and final grace reminders",()=>{
  const now=new Date("2026-11-29T00:00:00.000Z");
  expect(classifySubscriptionReminder(new Date("2026-11-29T00:30:00.000Z"),null,now)).toBe("invoice_due_today");
  expect(classifySubscriptionReminder(new Date("2026-11-28T12:00:00.000Z"),null,now)).toBe(null);
  expect(classifySubscriptionReminder(new Date("2026-11-25T12:00:00.000Z"),null,now)).toBe("invoice_past_due_3d");
  expect(classifySubscriptionReminder(new Date("2026-11-20T00:00:00.000Z"),new Date("2026-11-29T12:00:00.000Z"),now)).toBe("grace_ending_1d");
 });
});
