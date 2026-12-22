import { test, expect } from "vitest";
import { isKnownPushEndpoint } from "./push-endpoint.ts";

test("allows Google push", () => expect(isKnownPushEndpoint("https://fcm.googleapis.com/fcm/send/abc")).toBe(true));
test("allows Apple push", () => expect(isKnownPushEndpoint("https://web.push.apple.com/abc")).toBe(true));
test("allows Microsoft push", () => expect(isKnownPushEndpoint("https://wns2-ln2p.notify.windows.com/w/?token=x")).toBe(true));
test("refuses other sites", () => expect(isKnownPushEndpoint("https://evil.example.com/push")).toBe(false));
test("refuses internal addresses", () => expect(isKnownPushEndpoint("http://169.254.169.254/")).toBe(false));
test("refuses look-alike host", () => expect(isKnownPushEndpoint("https://fcm.googleapis.com.evil.com/x")).toBe(false));
