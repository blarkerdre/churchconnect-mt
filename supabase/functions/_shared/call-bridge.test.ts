import { describe, it, expect } from "vitest";
import { bridgeTwiml, normalizeCallNumber } from "./call-bridge.ts";

describe("call bridging", () => {
  it("dials the member only after the caller answers, showing the church number", () => {
    const t = bridgeTwiml("+447700900123", "+441632960000", "Grace & Truth <Church>");
    expect(t).toContain('<Dial callerId="+441632960000" timeout="30"><Number>+447700900123</Number></Dial>');
    expect(t).toContain("Grace &amp; Truth Church");
    expect(t).not.toContain("demo.twilio.com");
  });
  it("normalises UK numbers and rejects bad ones", () => {
    expect(normalizeCallNumber("07700 900123")).toBe("+447700900123");
    expect(normalizeCallNumber("+1 (647) 555-0123")).toBe("+16475550123");
    expect(normalizeCallNumber("abc")).toBeNull();
    expect(normalizeCallNumber(null)).toBeNull();
  });
});
