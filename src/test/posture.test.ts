import { describe, it, expect } from "vitest";
import { computePosture, freshness, recoveryReadiness, effectiveAgentState } from "@/lib/posture";

const base = { openIncidents: 0, criticalOpenIncidents: 0, containmentIncidents: 0, highOrCriticalEvents24h: 0 };
describe("posture", () => {
  it("normal with no incidents or high events", () => expect(computePosture(base)).toBe("NORMAL"));
  it("elevated with high events", () => expect(computePosture({ ...base, highOrCriticalEvents24h: 1 })).toBe("ELEVATED"));
  it("critical with open critical incident", () => expect(computePosture({ ...base, openIncidents: 1, criticalOpenIncidents: 1 })).toBe("CRITICAL"));
  it("containment outranks critical", () => expect(computePosture({ ...base, criticalOpenIncidents: 1, containmentIncidents: 1 })).toBe("CONTAINMENT"));
});
describe("freshness", () => {
  const now = Date.parse("2026-01-01T12:00:00Z");
  it("no data", () => expect(freshness(null, now)).toBe("NO DATA"));
  it("stale after 15 min", () => expect(freshness("2026-01-01T11:40:00Z", now)).toBe("STALE"));
  it("live inside 15 min", () => expect(freshness("2026-01-01T11:50:00Z", now)).toBe("LIVE"));
});
describe("recovery readiness", () => {
  it("not ready without restore test", () => expect(recoveryReadiness({ verification: "VERIFIED_REMOTE", restore_test_passed: null })).toBe("NOT READY"));
  it("not ready unverified even if test passed", () => expect(recoveryReadiness({ verification: "UNVERIFIED", restore_test_passed: true })).toBe("NOT READY"));
  it("ready when verified and restore passed", () => expect(recoveryReadiness({ verification: "VERIFIED_LOCAL_ONLY", restore_test_passed: true })).toBe("READY"));
});
describe("agent state", () => {
  const now = Date.parse("2026-01-01T12:00:00Z");
  it("unconfigured agent never healthy", () => expect(effectiveAgentState({ configured: false, state: "ONLINE", last_run_at: "2026-01-01T11:59:00Z", heartbeat_at: "2026-01-01T11:59:00Z" }, now)).toBe("NOT CONFIGURED"));
  it("never executed", () => expect(effectiveAgentState({ configured: true, state: "ONLINE", last_run_at: null, heartbeat_at: null }, now)).toBe("NEVER EXECUTED"));
  it("stale heartbeat degrades", () => expect(effectiveAgentState({ configured: true, state: "ONLINE", last_run_at: "2026-01-01T10:00:00Z", heartbeat_at: "2026-01-01T10:00:00Z" }, now)).toBe("DEGRADED"));
});
