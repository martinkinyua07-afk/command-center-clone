import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { computePosture, effectiveAgentState, recoveryReadiness } from "./posture";

type Ctx = { supabase: any; userId: string };

async function roleOf(ctx: Ctx) {
  const { data } = await ctx.supabase.from("user_roles").select("role").eq("user_id", ctx.userId);
  const roles = (data ?? []).map((r: { role: string }) => r.role) as string[];
  return { roles, staff: roles.length > 0, canAct: roles.includes("admin") || roles.includes("operator") };
}
async function mustStaff(ctx: Ctx) {
  const r = await roleOf(ctx);
  if (!r.staff) throw new Error("Forbidden: no operator role");
  return r;
}
async function mustAct(ctx: Ctx) {
  const r = await roleOf(ctx);
  if (!r.canAct) throw new Error("Forbidden: operator or admin role required");
  return r;
}
async function audit(ctx: Ctx, action: string, target: string, payload: Record<string, unknown>) {
  await ctx.supabase.from("audit_log").insert({ actor: ctx.userId, action, target, payload });
}

export const getMe = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const r = await roleOf(context as Ctx);
    return { userId: context.userId, email: (context.claims as { email?: string })["email"] ?? null, ...r };
  });

export const getOverview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const ctx = context as Ctx;
    await mustStaff(ctx);
    const sb = ctx.supabase;
    const since = new Date(Date.now() - 24 * 3600_000).toISOString();
    const nowIso = new Date().toISOString();
    const c = (q: any) => q.then((r: { count: number | null }) => r.count ?? 0);

    const [openInc, critInc, contInc, events24, failedAuth, blocked, quarantines, agentsRes, backupsRes, healthRes, latestRes, bucketRes] =
      await Promise.all([
        c(sb.from("incidents").select("id", { count: "exact", head: true }).neq("status", "closed")),
        c(sb.from("incidents").select("id", { count: "exact", head: true }).neq("status", "closed").eq("severity", "critical")),
        c(sb.from("incidents").select("id", { count: "exact", head: true }).eq("status", "containment")),
        c(sb.from("security_events").select("id", { count: "exact", head: true }).gte("occurred_at", since)),
        c(sb.from("security_events").select("id", { count: "exact", head: true }).gte("occurred_at", since).eq("category", "auth.failed")),
        c(sb.from("ip_blocks").select("id", { count: "exact", head: true }).is("revoked_at", null).or(`expires_at.is.null,expires_at.gt.${nowIso}`)),
        c(sb.from("security_events").select("id", { count: "exact", head: true }).eq("category", "quarantine").neq("status", "closed")),
        sb.from("security_agents").select("*").order("sort_order"),
        sb.from("backup_jobs").select("*").order("started_at", { ascending: false }).limit(20),
        sb.from("health_checks").select("*"),
        sb.from("security_events").select("occurred_at").order("occurred_at", { ascending: false }).limit(1),
        // bounded: at most 5000 rows from the last 24h for server-side aggregation
        sb.from("security_events").select("occurred_at,severity,category,status,approx_lat,approx_lon,approx_country").gte("occurred_at", since).order("occurred_at", { ascending: false }).limit(5000),
      ]);

    const rows = (bucketRes.data ?? []) as Array<{ occurred_at: string; severity: string; category: string; status: string; approx_lat: number | null; approx_lon: number | null; approx_country: string | null }>;
    const hours: { hour: string; total: number; high: number }[] = [];
    for (let i = 23; i >= 0; i--) {
      const d = new Date(Date.now() - i * 3600_000);
      d.setMinutes(0, 0, 0);
      hours.push({ hour: d.toISOString(), total: 0, high: 0 });
    }
    const sev: Record<string, number> = { info: 0, low: 0, medium: 0, high: 0, critical: 0 };
    const cats: Record<string, number> = {};
    let blockedEv = 0, investigated = 0, highCount = 0;
    const geo: Record<string, { lat: number; lon: number; country: string | null; count: number }> = {};
    for (const r of rows) {
      const h = new Date(r.occurred_at); h.setMinutes(0, 0, 0);
      const b = hours.find((x) => x.hour === h.toISOString());
      const isHigh = r.severity === "high" || r.severity === "critical";
      if (b) { b.total++; if (isHigh) b.high++; }
      if (isHigh) highCount++;
      sev[r.severity] = (sev[r.severity] ?? 0) + 1;
      const top = r.category.split(".")[0] ?? r.category;
      cats[top] = (cats[top] ?? 0) + 1;
      if (r.status === "blocked") blockedEv++;
      if (r.status === "investigating") investigated++;
      if (r.approx_lat != null && r.approx_lon != null) {
        const k = `${r.approx_lat.toFixed(1)},${r.approx_lon.toFixed(1)}`;
        const g = geo[k] ?? { lat: r.approx_lat, lon: r.approx_lon, country: r.approx_country, count: 0 };
        g.count++; geo[k] = g;
      }
    }
    const now = Date.now();
    const agents = ((agentsRes.data ?? []) as any[]).map((a) => ({ ...a, effective_state: effectiveAgentState(a, now) }));
    const backups = (backupsRes.data ?? []) as any[];
    const lastGood = backups.find((b) => b.verification === "VERIFIED_LOCAL_ONLY" || b.verification === "VERIFIED_REMOTE") ?? null;

    return {
      posture: computePosture({ openIncidents: openInc, criticalOpenIncidents: critInc, containmentIncidents: contInc, highOrCriticalEvents24h: highCount }),
      metrics: {
        activeIncidents: openInc, criticalIncidents: critInc, detections24h: events24, failedAuth24h: failedAuth,
        blockedIps: blocked, activeQuarantines: quarantines,
        agentsAvailable: agents.filter((a) => ["ONLINE", "IDLE", "RUNNING"].includes(a.effective_state)).length,
        agentsTotal: agents.length,
        lastVerifiedBackup: lastGood?.finished_at ?? null,
      },
      sampled: rows.length, sampleCapped: rows.length >= 5000,
      hours, severity: sev, categories: cats, blockedVsInvestigated: { blocked: blockedEv, investigated },
      geo: Object.values(geo),
      agents,
      backups,
      recovery: recoveryReadiness(lastGood),
      health: healthRes.data ?? [],
      latestEventAt: (latestRes.data?.[0]?.occurred_at as string | undefined) ?? null,
      polledAt: new Date().toISOString(),
    };
  });

const eventsInput = z.object({
  severity: z.string().optional(),
  category: z.string().max(60).optional(),
  q: z.string().max(100).optional(),
  before: z.string().optional(),
  limit: z.number().int().min(1).max(200).default(50),
});

export const listEvents = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => eventsInput.parse(d))
  .handler(async ({ context, data }) => {
    const ctx = context as Ctx;
    await mustStaff(ctx);
    let q = ctx.supabase.from("security_events")
      .select("id,occurred_at,severity,category,source,actor,ip,description,status,action_taken,approx_country,details,incidents(ref)")
      .order("occurred_at", { ascending: false }).limit(data.limit);
    if (data.severity) q = q.eq("severity", data.severity);
    if (data.category) q = q.like("category", `${data.category.replace(/[%_]/g, "")}%`);
    if (data.q) { const s = data.q.replace(/[%_,()]/g, ""); q = q.or(`description.ilike.%${s}%,source.ilike.%${s}%,actor.ilike.%${s}%`); }
    if (data.before) q = q.lt("occurred_at", data.before);
    const { data: rows, error } = await q;
    if (error) throw new Error("Could not load events");
    return rows as any[];
  });

export const updateEventStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid(), status: z.enum(["new", "investigating", "blocked", "resolved", "false_positive"]) }).parse(d))
  .handler(async ({ context, data }) => {
    const ctx = context as Ctx;
    await mustAct(ctx);
    const { error } = await ctx.supabase.from("security_events").update({ status: data.status }).eq("id", data.id);
    if (error) throw new Error("Update failed");
    await audit(ctx, "event.status", data.id, { status: data.status });
    return { ok: true };
  });

export const blockIp = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({
    ip: z.string().regex(/^[0-9a-fA-F:.\/]{3,45}$/), reason: z.string().min(3).max(200), hours: z.number().int().min(1).max(8760).optional(),
  }).parse(d))
  .handler(async ({ context, data }) => {
    const ctx = context as Ctx;
    await mustAct(ctx);
    const expires_at = data.hours ? new Date(Date.now() + data.hours * 3600_000).toISOString() : null;
    const { error } = await ctx.supabase.from("ip_blocks").insert({ ip: data.ip, reason: data.reason, scope: "application", enforced: false, expires_at, created_by: ctx.userId });
    if (error) throw new Error("Could not block IP (check the address format)");
    await audit(ctx, "ip.block", data.ip, { reason: data.reason, hours: data.hours ?? null });
    return { ok: true };
  });

export const revokeIpBlock = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    const ctx = context as Ctx;
    await mustAct(ctx);
    const { error } = await ctx.supabase.from("ip_blocks").update({ revoked_at: new Date().toISOString() }).eq("id", data.id);
    if (error) throw new Error("Revoke failed");
    await audit(ctx, "ip.unblock", data.id, {});
    return { ok: true };
  });

export const listTable = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({
    table: z.enum(["ip_blocks", "incidents", "backup_jobs", "audit_log", "agent_runs"]),
    agent: z.string().max(40).optional(),
  }).parse(d))
  .handler(async ({ context, data }) => {
    const ctx = context as Ctx;
    await mustStaff(ctx);
    const order = { ip_blocks: "created_at", incidents: "opened_at", backup_jobs: "started_at", audit_log: "id", agent_runs: "started_at" }[data.table];
    let q = ctx.supabase.from(data.table).select("*").order(order, { ascending: false }).limit(200);
    if (data.table === "agent_runs" && data.agent) q = q.eq("agent_code", data.agent);
    const { data: rows, error } = await q;
    if (error) throw new Error("Could not load records");
    return rows as any[];
  });

export const verifyAuditChain = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const ctx = context as Ctx;
    await mustStaff(ctx);
    const { data, error } = await ctx.supabase.rpc("verify_audit_chain");
    if (error) throw new Error("Verification failed");
    const r = (data as Array<{ total: number; broken_at: number | null }>)[0] ?? { total: 0, broken_at: null };
    await audit(ctx, "audit.verify", "audit_log", { total: r.total, broken_at: r.broken_at });
    return { ...r, verifiedAt: new Date().toISOString() };
  });

export const createIncident = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ title: z.string().min(3).max(200), severity: z.enum(["low", "medium", "high", "critical"]) }).parse(d))
  .handler(async ({ context, data }) => {
    const ctx = context as Ctx;
    await mustAct(ctx);
    const ref = `INC-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${Math.floor(Math.random() * 1e5).toString().padStart(5, "0")}`;
    const { error } = await ctx.supabase.from("incidents").insert({ ref, title: data.title, severity: data.severity });
    if (error) throw new Error("Could not open incident");
    await audit(ctx, "incident.open", ref, { severity: data.severity });
    return { ref };
  });

export const setIncidentStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid(), status: z.enum(["open", "investigating", "containment", "closed"]) }).parse(d))
  .handler(async ({ context, data }) => {
    const ctx = context as Ctx;
    await mustAct(ctx);
    const patch: Record<string, unknown> = { status: data.status };
    if (data.status === "closed") patch["closed_at"] = new Date().toISOString();
    const { error } = await ctx.supabase.from("incidents").update(patch).eq("id", data.id);
    if (error) throw new Error("Update failed");
    await audit(ctx, "incident.status", data.id, { status: data.status });
    return { ok: true };
  });
