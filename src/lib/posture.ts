export type Posture = "NORMAL" | "ELEVATED" | "CRITICAL" | "CONTAINMENT";

export interface PostureInput {
  openIncidents: number;
  criticalOpenIncidents: number;
  containmentIncidents: number;
  highOrCriticalEvents24h: number;
}

/** Posture is derived only from recorded incidents and events. Containment outranks critical. */
export function computePosture(i: PostureInput): Posture {
  if (i.containmentIncidents > 0) return "CONTAINMENT";
  if (i.criticalOpenIncidents > 0) return "CRITICAL";
  if (i.openIncidents > 0 || i.highOrCriticalEvents24h > 0) return "ELEVATED";
  return "NORMAL";
}

export type Freshness = "LIVE" | "STALE" | "NO DATA";

/** Telemetry is STALE when the newest record is older than the allowed age. */
export function freshness(latestIso: string | null, now: number, maxAgeMs = 15 * 60_000): Freshness {
  if (!latestIso) return "NO DATA";
  return now - new Date(latestIso).getTime() > maxAgeMs ? "STALE" : "LIVE";
}

export type RecoveryReadiness = "READY" | "NOT READY" | "UNKNOWN";

/** Restore readiness needs a verified backup AND a passed restore test. */
export function recoveryReadiness(b: {
  verification: string;
  restore_test_passed: boolean | null;
} | null): RecoveryReadiness {
  if (!b) return "UNKNOWN";
  const verified = b.verification === "VERIFIED_LOCAL_ONLY" || b.verification === "VERIFIED_REMOTE";
  return verified && b.restore_test_passed === true ? "READY" : "NOT READY";
}

/** Agent state shown to operators: a registry row alone is never healthy. */
export function effectiveAgentState(a: {
  configured: boolean;
  state: string;
  last_run_at: string | null;
  heartbeat_at: string | null;
}, now: number): string {
  if (!a.configured) return "NOT CONFIGURED";
  if (!a.last_run_at) return "NEVER EXECUTED";
  if ((a.state === "ONLINE" || a.state === "RUNNING") &&
      (!a.heartbeat_at || now - new Date(a.heartbeat_at).getTime() > 30 * 60_000)) return "DEGRADED";
  return a.state;
}
