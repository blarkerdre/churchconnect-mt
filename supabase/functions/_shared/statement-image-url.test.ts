import { test, expect, vi } from "vitest";
import { ownStorageImageUrl } from "./storage-image-url.ts";

vi.stubGlobal("Deno", { env: { get: (k: string) => (k === "SUPABASE_URL" ? "https://proj.supabase.co" : undefined) } });

test("allows this app's own storage file", () =>
  expect(ownStorageImageUrl("https://proj.supabase.co/storage/v1/object/sign/church-documents/a/b.png?token=x") !== null).toBe(true));
test("refuses another website", () =>
  expect(ownStorageImageUrl("https://evil.example.com/storage/v1/object/public/x.png")).toBe(null));
test("refuses internal addresses", () =>
  expect(ownStorageImageUrl("http://169.254.169.254/latest/meta-data")).toBe(null));
test("refuses non-storage paths on own host", () =>
  expect(ownStorageImageUrl("https://proj.supabase.co/functions/v1/send-sms")).toBe(null));
test("refuses look-alike host", () =>
  expect(ownStorageImageUrl("https://proj.supabase.co.evil.com/storage/v1/object/public/x.png")).toBe(null));
