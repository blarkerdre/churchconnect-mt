import { describe,it,expect,vi } from "vitest";
vi.mock("npm:zod@3",async()=>await import("zod"));
import { BookingBody, validDateRange, verifiedPhone, hash, randomSecret } from "./rules.ts";
describe("public pastoral booking",()=>{
 it("requires consent and a valid email before sending codes",()=>{
  expect(BookingBody.safeParse({action:"start",slug:"church",name:"Guest",email:"guest@example.com",consent:true}).success).toBe(true);
  expect(BookingBody.safeParse({action:"start",slug:"church",name:"Guest",email:"invalid",consent:true}).success).toBe(false);
  expect(BookingBody.safeParse({action:"start",slug:"church",name:"Guest",email:"guest@example.com",consent:false}).success).toBe(false);
 });
 it("requires secret and six-digit codes",()=>{
  expect(BookingBody.safeParse({action:"verify",slug:"church",check:"00000000-0000-4000-8000-000000000001",secret:"a".repeat(64),email_code:"123456"}).success).toBe(true);
  expect(BookingBody.safeParse({action:"verify",slug:"church",check:"00000000-0000-4000-8000-000000000001",secret:"guess",email_code:"123456"}).success).toBe(false);
 });
 it("exposes only a week of valid calendar days",()=>{
  expect(validDateRange("2026-12-24","2026-12-30")).toBe(true);
  expect(validDateRange("2026-02-30","2026-03-01")).toBe(false);
  expect(validDateRange("2026-12-24","2027-02-01")).toBe(false);
 });
 it("normalises phone numbers for separate verification",()=>{
  expect(verifiedPhone("07494133959")).toBe("+447494133959");
  expect(verifiedPhone("")).toBe(null);
  expect(verifiedPhone("not-a-number")).toBe(null);
 });
 it("stores a digest instead of the random access secret",async()=>{
  const secret=randomSecret(); expect(secret).toHaveLength(64); expect(await hash(secret)).not.toBe(secret); expect(await hash(secret)).toHaveLength(64);
 });
});
