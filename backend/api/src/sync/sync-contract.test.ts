import { describe,it,expect } from "vitest";
import { z } from "zod";

const eventSchema=z.object({
 eventId:z.string().uuid(),sequence:z.number().int().positive().safe(),
 eventType:z.string().trim().min(3).max(80).regex(/^[a-z][a-z0-9_.-]+$/),
 schemaVersion:z.number().int().positive().max(100),
 occurredAt:z.string().datetime({offset:true}),
 payload:z.record(z.unknown()).refine(v=>Buffer.byteLength(JSON.stringify(v),"utf8")<=64_000)
}).strict();

describe("offline sync event contract",()=>{
 it("accepts a versioned idempotent event envelope",()=>{
  expect(eventSchema.safeParse({eventId:"b0a7d8f0-93c1-4c2a-8a3d-4f9e7b7f0a12",sequence:1,
   eventType:"pos.operator_note",schemaVersion:1,occurredAt:"2026-11-25T07:00:00+05:30",payload:{message:"queued"}}).success).toBe(true);
 });
 it("rejects invalid sequence, unsupported fields and oversized payloads",()=>{
  const base={eventId:"b0a7d8f0-93c1-4c2a-8a3d-4f9e7b7f0a12",sequence:0,eventType:"pos.operator_note",
   schemaVersion:1,occurredAt:"2026-11-25T07:00:00+05:30",payload:{}};
  expect(eventSchema.safeParse(base).success).toBe(false);
  expect(eventSchema.safeParse({...base,sequence:1,extra:true}).success).toBe(false);
  expect(eventSchema.safeParse({...base,sequence:1,payload:{blob:"x".repeat(65_000)}}).success).toBe(false);
 });
});
