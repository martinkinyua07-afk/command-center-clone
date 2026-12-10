import { z } from "zod";

const sev = z.enum(["info", "low", "medium", "high", "critical"]);
export const ingestSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("events"), items: z.array(z.object({
    external_id: z.string().max(100), occurred_at: z.string().datetime({ offset: true }), severity: sev,
    category: z.string().max(60), source: z.string().max(100), actor: z.string().max(200).nullable().optional(),
    ip: z.string().max(45).nullable().optional(), description: z.string().max(2000),
    status: z.enum(["new", "investigating", "blocked", "resolved", "false_positive"]).optional(),
    action_taken: z.string().max(200).nullable().optional(),
    approx_lat: z.number().min(-90).max(90).nullable().optional(), approx_lon: z.number().min(-180).max(180).nullable().optional(),
    approx_country: z.string().max(2).nullable().optional(), details: z.record(z.string(), z.unknown()).optional(),
  })).min(1).max(500) }),
  z.object({ type: z.literal("agent_status"), items: z.array(z.object({
    code: z.string().max(40), configured: z.boolean(),
    state: z.enum(["ONLINE", "IDLE", "RUNNING", "DEGRADED", "BLOCKED", "NOT CONFIGURED", "NEVER EXECUTED", "FAILED"]),
    last_run_at: z.string().datetime({ offset: true }).nullable().optional(), last_result: z.string().max(500).nullable().optional(),
    findings_count: z.number().int().min(0).optional(), next_run_at: z.string().datetime({ offset: true }).nullable().optional(),
  })).min(1).max(20) }),
  z.object({ type: z.literal("agent_run"), items: z.array(z.object({
    agent_code: z.string().max(40), started_at: z.string().datetime({ offset: true }), finished_at: z.string().datetime({ offset: true }).nullable().optional(),
    status: z.enum(["running", "success", "failed", "blocked"]), findings: z.number().int().min(0).default(0), summary: z.string().max(2000).nullable().optional(),
  })).min(1).max(100) }),
  z.object({ type: z.literal("backup"), items: z.array(z.object({
    started_at: z.string().datetime({ offset: true }), finished_at: z.string().datetime({ offset: true }).nullable().optional(),
    status: z.enum(["running", "success", "failed"]), verification: z.enum(["UNVERIFIED", "VERIFIED_LOCAL_ONLY", "VERIFIED_REMOTE", "FAILED"]),
    size_bytes: z.number().int().min(0).nullable().optional(), checksum: z.string().max(128).nullable().optional(),
    restore_tested_at: z.string().datetime({ offset: true }).nullable().optional(), restore_test_passed: z.boolean().nullable().optional(),
    notes: z.string().max(500).nullable().optional(),
  })).min(1).max(50) }),
  z.object({ type: z.literal("health"), items: z.array(z.object({
    component: z.enum(["laravel_api", "database", "queue", "scheduler", "cache", "storage", "host_firewall", "failed_jobs", "security_services"]),
    status: z.enum(["OK", "DEGRADED", "DOWN", "NOT CONFIGURED"]), detail: z.string().max(300).nullable().optional(),
  })).min(1).max(20) }),
]);
export type IngestPayload = z.infer<typeof ingestSchema>;

export const MAX_SKEW_SECONDS = 300;

async function hmacHex(secret: string, msg: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(msg));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

/** Signature = hex(HMAC-SHA256(secret, `${timestamp}.${rawBody}`)); timestamp within ±300s. */
export async function verifySignature(secret: string, timestamp: string | null, signature: string | null, body: string, nowSec: number) {
  if (!timestamp || !signature || !/^\d{10}$/.test(timestamp)) return false;
  if (Math.abs(nowSec - Number(timestamp)) > MAX_SKEW_SECONDS) return false;
  const expected = await hmacHex(secret, `${timestamp}.${body}`);
  return safeEqual(expected, signature.replace(/^sha256=/, "").toLowerCase());
}
export { hmacHex };
