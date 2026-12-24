import { z } from "npm:zod@3";
import { normalizeCallNumber } from "../_shared/call-bridge.ts";
export const BookingBody = z.discriminatedUnion("action", [
 z.object({ action: z.literal("slots"), slug: z.string().min(1).max(120), from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }),
 z.object({ action: z.literal("start"), slug: z.string().min(1).max(120), name: z.string().trim().min(2).max(100), email: z.string().trim().email().max(255), phone: z.string().max(30).optional(), consent: z.literal(true), website: z.string().max(200).optional() }),
 z.object({ action: z.literal("verify"), slug: z.string().min(1).max(120), check: z.string().uuid(), secret: z.string().regex(/^[a-f0-9]{64}$/), email_code: z.string().regex(/^\d{6}$/), phone_code: z.string().regex(/^\d{6}$/).optional() }),
 z.object({ action: z.literal("book"), slug: z.string().min(1).max(120), check: z.string().uuid(), secret: z.string().regex(/^[a-f0-9]{64}$/), pastor: z.string().uuid(), start: z.string().datetime({ offset: true }), mode: z.enum(["physical","video"]), reason: z.string().max(1000).optional() }),
 z.object({ action: z.literal("mine"), slug: z.string().min(1).max(120), check: z.string().uuid(), secret: z.string().regex(/^[a-f0-9]{64}$/) }),
 z.object({ action: z.literal("cancel"), slug: z.string().min(1).max(120), check: z.string().uuid(), secret: z.string().regex(/^[a-f0-9]{64}$/), appointment: z.string().uuid() }),
]);
export function verifiedPhone(raw?: string) { return raw?.trim() ? normalizeCallNumber(raw) : null; }
export async function hash(value: string) {
 return [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)))].map(b => b.toString(16).padStart(2,"0")).join("");
}
export function randomSecret() { return [...crypto.getRandomValues(new Uint8Array(32))].map(b=>b.toString(16).padStart(2,"0")).join(""); }
export function randomCode() { return String(100000 + crypto.getRandomValues(new Uint32Array(1))[0] % 900000); }
export function validDateRange(from: string,to: string) {
 const f=Date.parse(`${from}T00:00:00Z`), t=Date.parse(`${to}T00:00:00Z`);
 return Number.isFinite(f) && Number.isFinite(t) && new Date(f).toISOString().slice(0,10)===from && new Date(t).toISOString().slice(0,10)===to && t>=f && t-f<=7*86400000;
}
